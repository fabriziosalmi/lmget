package lmget

import (
	"os"

	"golang.org/x/sys/unix"
)

// cloneFile makes dst an APFS clone of src: its own file, sharing the blocks
// until one of the two changes. It fails across volumes and on filesystems
// without clones.
func cloneFile(src *os.File, dst string) error {
	return unix.Fclonefileat(int(src.Fd()), unix.AT_FDCWD, dst, 0)
}
