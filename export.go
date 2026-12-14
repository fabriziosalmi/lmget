package lmget

import (
	"crypto/sha256"
	"encoding/hex"
	"io"
	"os"
	"path/filepath"
	"runtime"
	"strings"
)

// Target is where a pulled model is made visible.
//
//	hf        the Hugging Face cache (transformers, mlx-lm, vLLM and huggingface_hub read it)
//	ollama    Ollama's models directory (ollama run reads it)
//	omlx      oMLX's models directory, as <dir>/<org>/<name>
//	lmstudio  LM Studio's models directory, as <dir>/<org>/<name>
//	jan, localai, exo, colibri, comfyui: see targets.go and comfyui.go
//	dir:PATH  a plain directory with the repository's file names
//	none      store only
//
// For omlx and lmstudio, Path is the app's models directory, resolved on this
// machine; a lock records only the kind.
type Target struct {
	Kind   string `json:"kind"`
	Path   string `json:"path,omitempty"`
	Folder string `json:"folder,omitempty"` // comfyui:FOLDER, the ComfyUI folder for every weight file
}

func ParseTarget(s string) (Target, error) {
	switch {
	case s == "" || s == "hf":
		return Target{Kind: "hf"}, nil
	case s == "none":
		return Target{Kind: "none"}, nil
	case s == "ollama":
		return Target{Kind: "ollama"}, nil
	case s == "comfyui" || strings.HasPrefix(s, "comfyui:"):
		folder := strings.TrimPrefix(strings.TrimPrefix(s, "comfyui"), ":")
		if s != "comfyui" && !comfyFolders[folder] {
			return Target{}, newErr(ExitUsage, "usage", "ComfyUI has no model folder "+quote(folder)).
				fix("--to comfyui:FOLDER", "one of "+strings.Join(ComfyFolders(), ", "))
		}
		dir, err := AppModelsDir("comfyui")
		if err != nil {
			return Target{}, err
		}
		return Target{Kind: "comfyui", Path: dir, Folder: folder}, nil
	case s == "omlx" || s == "lmstudio" || s == "jan" || s == "localai" || s == "exo" || s == "colibri":
		dir, err := AppModelsDir(s)
		if err != nil {
			return Target{}, err
		}
		return Target{Kind: s, Path: dir}, nil
	case strings.HasPrefix(s, "dir:") && len(s) > 4:
		p, err := filepath.Abs(s[4:])
		if err != nil {
			return Target{}, err
		}
		return Target{Kind: "dir", Path: p}, nil
	}
	return Target{}, newErr(ExitUsage, "usage", "unknown target "+quote(s)).
		fix("--to hf", "Hugging Face cache (default)").
		fix("--to ollama", "Ollama's models directory (Ollama models)").
		fix("--to omlx", "oMLX's models directory").
		fix("--to lmstudio", "LM Studio's models directory").
		fix("--to jan", "Jan (a GGUF), --to localai (GGUF files), --to exo (an MLX model)").
		fix("--to dir:./models/name", "plain directory").
		fix("--to none", "store only")
}

// HFCacheDir follows huggingface_hub: $HF_HUB_CACHE, $HF_HOME/hub,
// $XDG_CACHE_HOME/huggingface/hub, ~/.cache/huggingface/hub.
func HFCacheDir() string {
	if p := os.Getenv("HF_HUB_CACHE"); p != "" {
		return p
	}
	if p := os.Getenv("HF_HOME"); p != "" {
		return filepath.Join(p, "hub")
	}
	if p := os.Getenv("XDG_CACHE_HOME"); p != "" {
		return filepath.Join(p, "huggingface", "hub")
	}
	h, _ := os.UserHomeDir()
	return filepath.Join(h, ".cache", "huggingface", "hub")
}

// Export links the selected, verified files of plan into the target and
// returns the directory that holds them. It holds the store lock shared, as
// a pull does, so rm and doctor --verify cannot run meanwhile.
func (c *Client) Export(plan *Plan, t Target) (string, error) {
	unlock, err := c.store.flock(".lock", false, true)
	if err != nil {
		return "", diskErr(err)
	}
	defer unlock()
	revoked, err := c.revokedBlobs() // as Pull does: revoked bytes are never exported
	if err != nil {
		return "", err
	}
	all := make(map[string]bool, len(plan.Files))
	for _, f := range plan.Files {
		all[f.Path] = true
	}
	for _, f := range plan.Selected() {
		if err := revokedErr(revoked, f.Path, f.SHA256); err != nil {
			return "", err
		}
		if c.store.Has(f.SHA256, f.Size) { // as Pull does: the content under this name
			if err := c.checkStored(&f, isPickle(f.Path, all)); err != nil {
				return "", err
			}
		}
	}
	return c.export2(plan, t)
}

// export2 exports and records the links; the caller holds the store lock.
func (c *Client) export2(plan *Plan, t Target) (string, error) {
	p, links, err := c.export(plan, t)
	// links made before a failure are recorded too, or rm would never see them
	if len(links) > 0 || err == nil {
		if serr := c.store.saveManifest(plan, &ExportRecord{Kind: t.Kind, Path: p, Links: links}, nil); serr != nil && err == nil {
			err = diskErr(serr)
		}
	}
	if err != nil {
		return "", err
	}
	return p, nil
}

// TargetAccepts reports whether target t can hold plan's selection. Pull
// asks it before downloading, so a mismatch costs no bandwidth, and export
// asks it again.
func TargetAccepts(plan *Plan, t Target) error {
	switch t.Kind {
	case "hf":
		if plan.Ref.Source != "hf" {
			return newErr(ExitUsage, "usage", "the Hugging Face cache only holds Hugging Face repositories").
				fix("--to dir:PATH", "a plain directory (the default for URLs is the current one)")
		}
	case "ollama":
		if plan.Ref.Source == "hf" {
			if w, _ := ggufWeights(plan); len(w) > 0 {
				// Hugging Face serves its GGUF files to Ollama with the
				// manifest Ollama needs: lmget gets them that way
				return newErr(ExitUsage, "usage", "the Ollama export holds Ollama models: name this one as Ollama does").
					why("Hugging Face serves %s to Ollama with the chat template and parameters Ollama needs", plan.Ref.Repo).
					fix("lmget hf.co/"+plan.Ref.Repo+":"+ggufQuant(w[0].Path), "into Ollama, ready for ollama run")
			}
		}
		if plan.Ref.Source != "ollama" {
			return newErr(ExitUsage, "usage", "the Ollama export holds Ollama models only").
				fix("--to dir:PATH", "a plain directory")
		}
		for _, f := range plan.Files {
			if !f.Selected() {
				return newErr(ExitUsage, "usage", "the Ollama export needs every layer, "+f.Path+" is not selected").
					fix("", "drop --include and --exclude, or export to --to dir:PATH")
			}
		}
	case "jan", "localai", "exo", "colibri":
		return appAccepts(plan, t)
	case "comfyui":
		return comfyAccepts(plan, t)
	case "omlx", "lmstudio":
		if plan.Ref.Source != "hf" {
			return newErr(ExitUsage, "usage", appNames[t.Kind]+"'s models directory holds Hugging Face repositories here").
				fix("--to dir:PATH", "a plain directory")
		}
		if t.Kind == "omlx" && !hasWeights(plan, ".safetensors") {
			// oMLX finds a model by its config.json and *.safetensors: anything
			// else would sit in its directory unseen
			return newErr(ExitUsage, "usage", "oMLX loads safetensors models, and this selection has none").
				why("oMLX discovers a model by config.json and *.safetensors files").
				fix("", "pick an MLX or safetensors repository, e.g. an mlx-community one").
				fix("--to lmstudio", "LM Studio also loads GGUF")
		}
	}
	return nil
}

// export returns the target directory and the links it created in this call.
func (c *Client) export(plan *Plan, t Target) (string, []string, error) {
	for _, f := range plan.Selected() {
		if !hex64.MatchString(f.SHA256) || !c.store.Has(f.SHA256, f.Size) {
			return "", nil, newErr(ExitFailure, "export", f.Path+" is not in the store")
		}
		if !isLocalSlash(f.Path) {
			return "", nil, newErr(ExitFailure, "export", "unsafe path "+quote(f.Path))
		}
	}
	if err := TargetAccepts(plan, t); err != nil {
		return "", nil, err
	}
	switch t.Kind {
	case "hf":
		return c.exportHF(plan)
	case "dir":
		return c.exportDir(plan, t.Path, false)
	case "ollama":
		return c.exportOllama(plan)
	case "omlx", "lmstudio":
		return c.exportApp(plan, t)
	case "jan":
		return c.exportJan(plan, t)
	case "localai":
		return c.exportLocalAI(plan, t)
	case "exo":
		return c.exportExo(plan, t)
	case "colibri":
		return c.exportColibri(plan, t)
	case "comfyui":
		return c.exportComfyUI(plan, t)
	}
	return "", nil, nil
}

func (c *Client) exportHF(plan *Plan) (string, []string, error) {
	var links []string
	repoDir := hfRepoDir(plan.Ref.Repo)
	snap := filepath.Join(repoDir, "snapshots", plan.Commit)
	for _, f := range plan.Selected() {
		dst := filepath.Join(snap, filepath.FromSlash(f.Path))
		if dfi, err := os.Lstat(dst); err == nil && !(copiesAreLinks && dfi.Mode().IsRegular()) && c.cacheServes(dst, f) {
			continue // another tool's download, in whatever layout: neither changed nor recorded, so rm leaves it
		}
		etag := f.SHA256 // huggingface_hub names LFS blobs by sha256, others by git id
		if f.GitSHA1 != "" {
			etag = f.GitSHA1
		}
		blob := filepath.Join(repoDir, "blobs", etag)
		if err := os.MkdirAll(filepath.Dir(blob), 0o755); err != nil {
			return snap, links, diskErr(err)
		}
		storeBlob := c.store.BlobPath(f.SHA256)
		mine := true
		fi, err := os.Lstat(blob)
		switch {
		case err != nil: // absent
			if err := linkOrSymlink(storeBlob, blob); err != nil {
				return snap, links, diskErr(err)
			}
		case same(storeBlob, blob): // ours from an earlier run
		case fi.Mode().IsRegular() && hasContent(blob, f.Size, f.SHA256):
			mine = false // huggingface_hub's own download, with the right bytes
		case c.cacheServes(blob, f):
			mine = false // the same, as a link to the cache's shared blobs (huggingface_hub 2)
		default: // wrong bytes, wrong size or not a file: serve the verified ones
			os.Remove(blob)
			if err := linkOrSymlink(storeBlob, blob); err != nil {
				return snap, links, diskErr(err)
			}
		}
		if mine {
			links = append(links, blob)
		}
		if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
			return snap, links, diskErr(err)
		}
		rel, err := filepath.Rel(filepath.Dir(dst), blob)
		if err != nil {
			return snap, links, err
		}
		created := false
		if cur, err := os.Readlink(dst); err != nil || cur != rel {
			if same(storeBlob, dst) { // a link to the blob from an earlier run on Windows
				links = append(links, dst)
				continue
			}
			if dfi, err := os.Lstat(dst); err == nil && copiesAreLinks && dfi.Mode().IsRegular() && hasContent(dst, f.Size, f.SHA256) {
				links = append(links, dst) // lmget's copy from an earlier run, still right: not copied again
				continue
			}
			os.Remove(dst)
			if err := os.Symlink(rel, dst); err != nil {
				// Windows without Developer Mode cannot make symlinks; there
				// huggingface_hub keeps the file itself in the snapshot, and so
				// does lmget, as a hard link to the store
				if runtime.GOOS != "windows" {
					return snap, links, diskErr(err)
				}
				if err := linkOrSymlink(storeBlob, dst); err != nil {
					return snap, links, diskErr(err)
				}
			}
			created = true
		}
		if created || mine {
			links = append(links, dst)
		}
	}
	if plan.Ref.Revision != plan.Commit {
		ref := filepath.Join(repoDir, "refs", filepath.FromSlash(plan.Ref.Revision))
		// a pinned commit fills an empty ref (so offline loading finds the
		// snapshot) but never moves one that is there: only a commit just
		// resolved from the revision says where the revision is now
		_, statErr := os.Stat(ref)
		if plan.fresh || os.IsNotExist(statErr) {
			if err := os.MkdirAll(filepath.Dir(ref), 0o755); err != nil {
				return snap, links, diskErr(err)
			}
			if err := writeFileAtomic(ref, []byte(plan.Commit)); err != nil {
				return snap, links, diskErr(err)
			}
		}
	}
	return snap, links, nil
}

// exportDir links the plan's files under root. With replaceOwn (an app's
// models directory, one revision per model), links lmget made earlier to
// other stored bytes are replaced, and its links to files the plan no longer
// has are removed, so the app never loads two revisions mixed; files lmget
// did not create are never touched.
func (c *Client) exportDir(plan *Plan, root string, replaceOwn bool) (string, []string, error) {
	var links []string
	// the target is the one the user chose (or a lock target already checked
	// to be inside the project): create it, so the checks below can resolve it
	if err := os.MkdirAll(root, 0o755); err != nil {
		return root, nil, diskErr(err)
	}
	own := c.ownLinkCheck()
	for _, f := range plan.Selected() {
		dst := filepath.Join(root, filepath.FromSlash(f.Path))
		src := c.store.BlobPath(f.SHA256)
		// every file, not only the root: a symlinked directory committed
		// below the target must not carry a file anywhere else
		if err := exportContained(root, filepath.Dir(dst)); err != nil {
			return root, links, err
		}
		if same(src, dst) {
			links = append(links, dst) // ours from an earlier run: keep it recorded
			continue
		}
		if _, err := os.Lstat(dst); err == nil {
			switch {
			case replaceOwn && own(dst):
				if err := os.Remove(dst); err != nil {
					return root, links, diskErr(err)
				}
			case hasContent(dst, f.Size, f.SHA256):
				continue // identical bytes already there (e.g. from another store): leave them
			default:
				return root, links, newErr(ExitFailure, "export", dst+" already exists").
					why("lmget does not overwrite files it did not create").
					fix("", "remove it, or export to another directory")
			}
		}
		if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
			return root, links, diskErr(err)
		}
		if err := exportContained(root, filepath.Dir(dst)); err != nil { // after creating it, again
			return root, links, err
		}
		if err := linkOrSymlink(src, dst); err != nil {
			return root, links, diskErr(err)
		}
		links = append(links, dst)
	}
	if replaceOwn {
		if err := pruneOwn(root, plan, own); err != nil {
			return root, links, err
		}
	}
	return root, links, nil
}

// exportContained checks that dir, with symlinks resolved, is root or below
// it, and that no component of the resolved path is a .git directory.
func exportContained(root, dir string) error {
	refuse := func(why string) error {
		return newErr(ExitUsage, "export", "refusing to write "+dir).
			why("%s", why).
			fix("", "remove the symlink or choose another target")
	}
	if err := within(root, dir); err != nil {
		return refuse(err.Error())
	}
	real, err := resolveExisting(dir)
	if err != nil {
		return diskErr(err)
	}
	for _, seg := range strings.Split(filepath.ToSlash(real), "/") {
		if isGitName(seg) {
			return refuse("the path goes through a .git directory")
		}
	}
	return nil
}

// hasContent reports whether path is a regular file with exactly these bytes.
func hasContent(path string, size int64, sum string) bool {
	fi, err := os.Stat(path)
	if err != nil || !fi.Mode().IsRegular() || fi.Size() != size {
		return false
	}
	f, err := os.Open(path)
	if err != nil {
		return false
	}
	defer f.Close()
	h := sha256.New()
	if _, err := io.Copy(h, f); err != nil {
		return false
	}
	return hex.EncodeToString(h.Sum(nil)) == sum
}

func same(a, b string) bool {
	fa, err1 := os.Stat(a)
	fb, err2 := os.Lstat(b)
	if err1 != nil || err2 != nil {
		return false
	}
	if fb.Mode()&os.ModeSymlink != 0 {
		t, err := os.Readlink(b)
		return err == nil && t == a
	}
	return os.SameFile(fa, fb)
}

// linkOrSymlink hardlinks (zero copy, survives store cleanup) and falls back
// to an absolute symlink across filesystems.
func linkOrSymlink(src, dst string) error {
	err := os.Link(src, dst)
	if err == nil {
		return nil
	}
	// only when a hard link is impossible here; a missing source is an error,
	// not a reason to leave a dangling symlink
	if cannotHardlink(err) {
		return linkFallback(src, dst)
	}
	return err
}
