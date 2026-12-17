package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestMissingPayload(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "Новая сборка")
	required := []string{"node.exe", "dist-server/portable.js", "dist/index.html", "node_modules/express/package.json", "node_modules/socket.io/package.json"}
	check := func(expected string) {
		t.Helper()
		if got := filepath.ToSlash(missingPayload(dir)); got != expected {
			t.Fatalf("expected %q, got %q", expected, got)
		}
	}
	check(required[0])
	for _, rel := range required {
		file := filepath.Join(dir, filepath.FromSlash(rel))
		if err := os.MkdirAll(filepath.Dir(file), 0700); err != nil {
			t.Fatal(err)
		}
		check(rel)
		if err := os.WriteFile(file, []byte{}, 0600); err != nil {
			t.Fatal(err)
		}
		check(rel)
		if err := os.WriteFile(file, []byte("nonempty fixture"), 0600); err != nil {
			t.Fatal(err)
		}
	}
	check("")
	f := filepath.Join(dir, "dist-server", "portable.js")
	if err := os.Remove(f); err != nil {
		t.Fatal(err)
	}
	if err := os.Mkdir(f, 0700); err != nil {
		t.Fatal(err)
	}
	check(required[1])
}
