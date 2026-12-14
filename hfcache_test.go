package lmget

import (
	"bytes"
	"context"
	"maps"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

// The layouts other tools leave in the Hugging Face cache.
const (
	hubBlobs  = "blobs"      // huggingface_hub: blobs by sha256 (LFS) or git id, linked from the snapshot
	hubPlace  = "in place"   // the files in the snapshot (no symlinks: Windows)
	hubShared = "shared"     // huggingface_hub 2.3: a large file's blob links to <cache>/blobs/xx/<id>
	hubSHA    = "all by sha" // openface 0.4.3: every blob by sha256, small files too
)

var hubLayouts = []string{hubBlobs, hubPlace, hubShared, hubSHA}

// hfHubCache makes a cache with files in that layout and returns where the
// bytes of each file are.
func hfHubCache(t *testing.T, repo string, files []fakeFile, layout string) (cache string, paths []string) {
	t.Helper()
	cache = t.TempDir()
	t.Setenv("HF_HUB_CACHE", cache)
	dir := hfRepoDir(repo)
	must := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	write := func(p string, b []byte) {
		must(os.MkdirAll(filepath.Dir(p), 0o755))
		must(os.WriteFile(p, b, 0o644))
		paths = append(paths, p)
	}
	link := func(dst, p string) {
		must(os.MkdirAll(filepath.Dir(p), 0o755))
		rel, err := filepath.Rel(filepath.Dir(p), dst)
		must(err)
		if err := os.Symlink(rel, p); err != nil {
			t.Skip("no symlinks here: " + err.Error())
		}
	}
	for _, ff := range files {
		snap := filepath.Join(dir, "snapshots", commit, filepath.FromSlash(ff.path))
		if layout == hubPlace {
			write(snap, ff.data)
			continue
		}
		name := gitID(ff.data)
		if ff.lfs || layout == hubSHA {
			name = sha(ff.data)
		}
		blob := filepath.Join(dir, "blobs", name)
		if layout == hubShared && ff.lfs {
			id := sha([]byte("xet " + name))
			shared := filepath.Join(cache, "blobs", id[:2], id)
			write(shared, ff.data)
			link(shared, blob)
		} else {
			write(blob, ff.data)
		}
		link(blob, snap)
	}
	return cache, paths
}

func noTmpLeft(t *testing.T, c *Client) {
	t.Helper()
	for _, g := range []string{"*.part", "*.state"} {
		if left, _ := filepath.Glob(filepath.Join(c.store.Root(), "tmp", g)); len(left) != 0 {
			t.Errorf("left in tmp: %v", left)
		}
	}
}

// What huggingface_hub already downloaded is not downloaded again, for files
// known by sha256 and by git id, and in both layouts of the cache.
func TestPullTakesFilesFromTheHFCache(t *testing.T) {
	for _, layout := range hubLayouts {
		f := &fakeHF{files: modelFiles()}
		srv := httptest.NewServer(f.handler())
		c := newTestClient(t, srv, t.TempDir())
		hfHubCache(t, "org/m", f.files, layout)
		from := map[string]string{}
		out, err := c.Pull(context.Background(), Request{Ref: hfRef("org/m"), Target: Target{Kind: "none"}}, func(e Event) {
			if e.Type == EvFileDone {
				from[e.File] = e.From
			}
		})
		srv.Close()
		if err != nil {
			t.Fatal(err)
		}
		if out.Fetched != 0 || f.served.Load() != 0 {
			t.Errorf("%s: %d bytes fetched, %d served", layout, out.Fetched, f.served.Load())
		}
		for _, ff := range f.files {
			if b, _ := os.ReadFile(c.store.BlobPath(sha(ff.data))); !bytes.Equal(b, ff.data) {
				t.Errorf("%s: %s is not in the store", layout, ff.path)
			}
			if from[ff.path] != HFCacheOrigin {
				t.Errorf("%s: %s from %q", layout, ff.path, from[ff.path])
			}
		}
		noTmpLeft(t, c)
	}
}

// The cache is not trusted: same name and size, other bytes, and the file is
// downloaded. The user's file is not touched by a pull that does not export there.
func TestWrongBytesInTheHFCacheAreDownloaded(t *testing.T) {
	f := &fakeHF{files: modelFiles()}
	srv := httptest.NewServer(f.handler())
	defer srv.Close()
	c := newTestClient(t, srv, t.TempDir())
	_, paths := hfHubCache(t, "org/m", f.files, hubBlobs)
	for i, p := range paths {
		bad := bytes.Clone(f.files[i].data)
		bad[len(bad)/2] ^= 1
		os.WriteFile(p, bad, 0o644)
	}
	out := pullTo(t, c, "org/m", Target{Kind: "none"})
	if out.Fetched != out.Plan.Bytes {
		t.Errorf("fetched %d of %d bytes", out.Fetched, out.Plan.Bytes)
	}
	for i, ff := range f.files {
		if b, _ := os.ReadFile(c.store.BlobPath(sha(ff.data))); !bytes.Equal(b, ff.data) {
			t.Errorf("%s: wrong bytes in the store", ff.path)
		}
		if b, _ := os.ReadFile(paths[i]); len(b) != len(ff.data) || bytes.Equal(b, ff.data) {
			t.Errorf("%s: the cache's file was changed", ff.path)
		}
	}
	noTmpLeft(t, c)
}

// The cache stays the other tool's, in every layout: a pull does not change
// it, rewriting a file there does not change the store, and after rm every
// file is still where that tool looks for it.
func TestTheHFCacheStaysTheOtherTools(t *testing.T) {
	for _, layout := range hubLayouts {
		t.Run(layout, func(t *testing.T) {
			if copiesAreLinks && layout == hubPlace {
				t.Skip("on Windows a copy with a blob's bytes is taken as lmget's")
			}
			f := &fakeHF{files: modelFiles()}
			srv := httptest.NewServer(f.handler())
			defer srv.Close()
			c := newTestClient(t, srv, t.TempDir())
			cache, paths := hfHubCache(t, "org/m", f.files, layout)
			tree := func() map[string]string {
				m := map[string]string{}
				filepath.WalkDir(cache, func(p string, d os.DirEntry, err error) error {
					if err != nil || d.IsDir() || filepath.Base(filepath.Dir(p)) == "refs" {
						return err
					}
					fi, err := os.Lstat(p)
					if err != nil {
						return err
					}
					to, _ := os.Readlink(p)
					m[p] = fi.Mode().String() + " " + fi.ModTime().String() + " " + to
					return nil
				})
				return m
			}
			before := tree()
			if out := pullTo(t, c, "org/m", Target{Kind: "hf"}); out.Fetched != 0 {
				t.Fatalf("setup: fetched %d", out.Fetched)
			}
			if after := tree(); !maps.Equal(before, after) {
				t.Errorf("the pull changed the cache:\n%v\n%v", before, after)
			}
			fh, err := os.OpenFile(paths[0], os.O_WRONLY, 0)
			if err != nil {
				t.Fatal(err)
			}
			fh.WriteAt([]byte("rewritten"), 100)
			fh.Close()
			if b, _ := os.ReadFile(c.store.BlobPath(sha(f.files[0].data))); !bytes.Equal(b, f.files[0].data) {
				t.Error("rewriting the cache's file changed the store")
			}
			if _, err := c.Remove(hfRef("org/m")); err != nil {
				t.Fatal(err)
			}
			for _, ff := range f.files {
				if _, err := os.Stat(filepath.Join(cache, "models--org--m", "snapshots", commit, filepath.FromSlash(ff.path))); err != nil {
					t.Errorf("rm took a file another tool downloaded: %v", err)
				}
			}
		})
	}
}

// A new commit with the same weights: the blob is there, as a link to the
// shared blobs, and only the new snapshot is lmget's to make and to remove.
func TestASharedBlobIsLinkedNotReplaced(t *testing.T) {
	f := &fakeHF{files: modelFiles()}
	srv := httptest.NewServer(f.handler())
	defer srv.Close()
	c := newTestClient(t, srv, t.TempDir())
	cache, _ := hfHubCache(t, "org/m", f.files, hubShared)
	repo := filepath.Join(cache, "models--org--m")
	if err := os.Rename(filepath.Join(repo, "snapshots", commit), filepath.Join(repo, "snapshots", "old")); err != nil {
		t.Fatal(err)
	}
	blob := filepath.Join(repo, "blobs", sha(f.files[0].data))
	want, _ := os.Readlink(blob)
	out := pullTo(t, c, "org/m", Target{Kind: "hf"})
	if out.Fetched != 0 { // no snapshot of this commit: found by sha256 and by git id
		t.Errorf("fetched %d bytes the cache's blobs hold", out.Fetched)
	}
	if b, _ := os.ReadFile(filepath.Join(out.Path, "model.safetensors")); !bytes.Equal(b, f.files[0].data) {
		t.Error("the new snapshot does not serve the model")
	}
	if _, err := c.Remove(hfRef("org/m")); err != nil {
		t.Fatal(err)
	}
	if got, err := os.Readlink(blob); err != nil || got != want {
		t.Errorf("the shared blob's link is now %q (%v), was %q", got, err, want)
	}
	if _, err := os.Stat(filepath.Join(repo, "snapshots", "old", "model.safetensors")); err != nil {
		t.Errorf("the other commit's snapshot broke: %v", err)
	}
}

// Another repository's directory is not searched, and a partial download is
// kept when the cache holds other bytes.
func TestHFCacheKeepsToTheRepositoryAndThePartial(t *testing.T) {
	f := &fakeHF{files: modelFiles()[:1]}
	srv := httptest.NewServer(f.handler())
	defer srv.Close()
	c := newTestClient(t, srv, t.TempDir())
	hfHubCache(t, "other/m", f.files, hubBlobs)
	_, paths := hfHubCache(t, "org/m", f.files, hubBlobs)
	os.WriteFile(paths[0], make([]byte, len(f.files[0].data)), 0o644)

	ctx, cancel := context.WithCancel(context.Background())
	stop := func(total int64) {
		if total > 2<<20 {
			cancel()
		}
	}
	f.onByte.Store(&stop)
	if _, err := c.Pull(ctx, Request{Ref: hfRef("org/m"), Target: Target{Kind: "none"}}, nil); err == nil {
		t.Fatal("setup: the pull was not interrupted")
	}
	f.onByte.Store(nil)
	out := pullTo(t, c, "org/m", Target{Kind: "none"})
	if out.Fetched == 0 || out.Fetched >= out.Plan.Bytes {
		t.Errorf("fetched %d of %d: the partial download was not resumed", out.Fetched, out.Plan.Bytes)
	}

	c2 := newTestClient(t, srv, t.TempDir())
	hfHubCache(t, "other/m", f.files, hubBlobs)
	if out := pullTo(t, c2, "org/m", Target{Kind: "none"}); out.Fetched != out.Plan.Bytes {
		t.Errorf("fetched %d of %d: another repository's cache was used", out.Fetched, out.Plan.Bytes)
	}
}

// What lmget linked into the cache is still lmget's on the next pull, even
// when the record of the first one is gone; and a link out of the cache (an
// older store's) is replaced, since nothing keeps its target there.
func TestLmgetsOwnCacheLinksAreNotTakenForAnotherTools(t *testing.T) {
	f := &fakeHF{files: modelFiles()}
	srv := httptest.NewServer(f.handler())
	defer srv.Close()
	c := newTestClient(t, srv, t.TempDir())
	cache := t.TempDir()
	t.Setenv("HF_HUB_CACHE", cache)
	pullTo(t, c, "org/m", Target{Kind: "hf"})
	if err := os.RemoveAll(filepath.Join(c.store.Root(), "refs", "hf")); err != nil {
		t.Fatal(err)
	}
	pullTo(t, c, "org/m", Target{Kind: "hf"})
	if _, err := c.Remove(hfRef("org/m")); err != nil {
		t.Fatal(err)
	}
	if left, _ := os.ReadDir(filepath.Join(cache, "models--org--m", "blobs")); len(left) != 0 {
		t.Errorf("rm left %d of lmget's blobs in the cache", len(left))
	}

	outside := filepath.Join(t.TempDir(), "blob")
	os.WriteFile(outside, f.files[0].data, 0o644)
	blob := filepath.Join(cache, "models--org--m", "blobs", sha(f.files[0].data))
	os.MkdirAll(filepath.Dir(blob), 0o755)
	if err := os.Symlink(outside, blob); err != nil {
		t.Skip("no symlinks here: " + err.Error())
	}
	pullTo(t, c, "org/m", Target{Kind: "hf"})
	if to, _ := os.Readlink(blob); to == outside {
		t.Error("the cache still links to a file outside it")
	}
}

// A clone or a copy, whichever the filesystem gives: the bytes, over what a
// killed run left.
func TestCopyForStore(t *testing.T) {
	dir := t.TempDir()
	src, dst := filepath.Join(dir, "a"), filepath.Join(dir, "b")
	data := randBytes(3<<20 + 7)
	os.WriteFile(src, data, 0o644)
	os.WriteFile(dst, []byte("left by a killed run"), 0o444)
	var cnt counters
	if err := copyForStore(context.Background(), src, dst, int64(len(data)), &cnt); err != nil {
		t.Fatal(err)
	}
	if b, _ := os.ReadFile(dst); !bytes.Equal(b, data) || cnt.done.Load() != int64(len(data)) {
		t.Errorf("copied %d bytes, counted %d", len(b), cnt.done.Load())
	}
}
