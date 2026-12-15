package lmget

import (
	"context"
	"io"
	"os"
	"path/filepath"
	"strings"
)

// HFCacheOrigin is File.From for bytes another tool (huggingface_hub, a
// Transformers run) had already downloaded into the Hugging Face cache.
const HFCacheOrigin = "hf-cache"

// hfRepoDir is the repository's directory in the Hugging Face cache.
func hfRepoDir(repo string) string {
	return filepath.Join(HFCacheDir(), "models--"+strings.ReplaceAll(repo, "/", "--"))
}

// cacheServes reports whether path, with its symlinks resolved, is a file of
// the Hugging Face cache itself with exactly f's bytes, and not lmget's blob.
func (c *Client) cacheServes(path string, f File) bool {
	root, err := filepath.EvalSymlinks(HFCacheDir())
	if err != nil {
		return false
	}
	real, err := filepath.EvalSymlinks(path)
	if err != nil || !strings.HasPrefix(real, root+string(os.PathSeparator)) {
		return false
	}
	fi, err := os.Stat(real)
	if err != nil {
		return false
	}
	if own, err := os.Stat(c.store.BlobPath(f.SHA256)); err == nil && os.SameFile(own, fi) {
		return false
	}
	return hasContent(real, f.Size, f.SHA256)
}

// fromHFCache takes a file of a Hugging Face model from the Hugging Face
// cache, when another tool already downloaded it there, instead of fetching
// it again. Only the same repository's directory is looked at: the blob named
// by the published hash, then the file of that commit's snapshot (on Windows
// without symlinks the snapshot holds the file itself).
//
// The cache is never trusted and never changed. The bytes are copied first (a
// clone where the filesystem has them, so no extra space), and it is lmget's
// copy that is hashed, against the same published hashes as a download. A
// copy, not a hard link: the file stays the other tool's, so rm leaves it
// alone and a tool that rewrites it cannot change the store.
//
// The copy has its own name in tmp: a partial download of the same file is
// kept, and resumed, when the cache turns out to hold other bytes. It returns
// the path of the verified copy and its sha256, or ok false, for whatever
// reason: then the file is downloaded as if the cache were empty.
func (c *Client) fromHFCache(ctx context.Context, ref Ref, commit string, f File, part string, cnt *counters) (tmp, sum string, ok bool) {
	if ref.Source != "hf" || f.data != nil || f.Size == 0 || (f.SHA256 == "" && f.GitSHA1 == "") {
		return "", "", false
	}
	dir := hfRepoDir(ref.Repo)
	var candidates []string
	if hex64.MatchString(f.SHA256) {
		candidates = append(candidates, filepath.Join(dir, "blobs", f.SHA256))
	}
	if hex40.MatchString(f.GitSHA1) {
		candidates = append(candidates, filepath.Join(dir, "blobs", f.GitSHA1))
	}
	if hex40.MatchString(commit) && isLocalSlash(f.Path) {
		candidates = append(candidates, filepath.Join(dir, "snapshots", commit, filepath.FromSlash(f.Path)))
	}
	tmp = strings.TrimSuffix(part, ".part") + ".hf-cache.part"
	var tried []os.FileInfo
next:
	for _, src := range candidates {
		fi, err := os.Stat(src)
		if err != nil || !fi.Mode().IsRegular() || fi.Size() != f.Size {
			continue
		}
		for _, t := range tried { // a snapshot's symlink to a blob already refused
			if os.SameFile(t, fi) {
				continue next
			}
		}
		tried = append(tried, fi)
		if err := copyForStore(ctx, src, tmp, f.Size, cnt); err == nil {
			if sum, err = c.verify(tmp, &f); err == nil {
				return tmp, sum, true
			}
		}
		os.Remove(tmp)
		cnt.done.Store(0)
		if ctx.Err() != nil {
			break
		}
	}
	return "", "", false
}

// copyForStore makes dst a separate, durable file with the bytes of src: a
// clone where the system has them, else a copy.
func copyForStore(ctx context.Context, src, dst string, size int64, cnt *counters) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()
	os.Remove(dst) // left by a run that was killed
	if cloneFile(in, dst) == nil {
		cl, err := os.Open(dst)
		if err != nil {
			return err
		}
		defer cl.Close()
		cnt.done.Store(size)
		return syncFile(cl)
	}
	out, err := os.OpenFile(dst, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
	if err != nil {
		return err
	}
	defer out.Close()
	for left := size; left > 0; {
		if err := ctx.Err(); err != nil {
			return err
		}
		// file to file, in steps: on Linux the kernel copies, and shares the
		// blocks on Btrfs and XFS
		n, err := io.CopyN(out, in, min(left, 64<<20))
		cnt.done.Add(n)
		if err != nil {
			return err
		}
		left -= n
	}
	return syncFile(out)
}
