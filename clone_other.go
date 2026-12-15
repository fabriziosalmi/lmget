//go:build !darwin

package lmget

import (
	"errors"
	"os"
)

// cloneFile: no clone call here. On Linux the copy that follows shares the
// blocks where the filesystem can.
func cloneFile(*os.File, string) error { return errors.ErrUnsupported }
