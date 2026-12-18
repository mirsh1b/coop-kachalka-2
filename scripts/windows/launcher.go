package main

import (
	"bufio"
	"bytes"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"syscall"
	"time"
	"unsafe"
)

const portableVersion = "5.0.1"

var kernel = syscall.NewLazyDLL("kernel32.dll")
var shell = syscall.NewLazyDLL("shell32.dll")
var windows = syscall.NewLazyDLL("user32.dll")

func utf(s string) *uint16 { v, _ := syscall.UTF16PtrFromString(s); return v }

func msg(s string) {
	x, y := utf(s), utf("Качалка богов")
	windows.NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(x)), uintptr(unsafe.Pointer(y)), 0x10)
	runtime.KeepAlive(x)
	runtime.KeepAlive(y)
}
func confirm(s string) bool {
	x, y := utf(s), utf("Качалка богов")
	r, _, _ := windows.NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(x)), uintptr(unsafe.Pointer(y)), 0x124)
	runtime.KeepAlive(x)
	runtime.KeepAlive(y)
	return r == 6
}
func open(url string) {
	x, y := utf("open"), utf(url)
	r, _, _ := shell.NewProc("ShellExecuteW").Call(0, uintptr(unsafe.Pointer(x)), uintptr(unsafe.Pointer(y)), 0, 0, 1)
	runtime.KeepAlive(x)
	runtime.KeepAlive(y)
	if r <= 32 {
		msg("Откройте в браузере: " + url)
	}
}
func request(port int, token string, stop bool, version ...string) bool {
	if port < 1 || port > 65535 || len(token) != 32 {
		return false
	}
	c := http.Client{Timeout: 700 * time.Millisecond, Transport: &http.Transport{DisableKeepAlives: true}, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	req, _ := http.NewRequest("GET", fmt.Sprintf("http://127.0.0.1:%d/healthz", port), nil)
	req.Header.Set("X-Gym-Auth", token)
	if stop {
		req.Header.Set("X-Gym-Stop", "1")
	}
	res, err := c.Do(req)
	if err != nil {
		return false
	}
	defer res.Body.Close()
	return res.StatusCode == 200 && res.Header.Get("X-Gym-Portable") == token && (len(version) == 0 || version[0] == res.Header.Get("X-Gym-Version"))
}

type State struct {
	port        int
	token, mode string
}

func readState(path string) (State, bool) {
	raw, e := os.ReadFile(path)
	if e != nil || len(raw) > 100 {
		return State{}, false
	}
	parts := bytes.Fields(raw)
	if len(parts) != 3 {
		return State{}, false
	}
	p, e := strconv.Atoi(string(parts[0]))
	if e != nil {
		return State{}, false
	}
	t, m := string(parts[1]), string(parts[2])
	if (m != "local" && m != "lan") || !request(p, t, false) {
		return State{}, false
	}
	return State{p, t, m}, true
}

// Check the unpacked application, without writing or starting it. Incomplete
// updates must never prompt the owner to stop the working older server.
func missingPayload(app string) string {
	for _, path := range [][]string{
		{"node.exe"}, {"dist-server", "portable.js"}, {"dist", "index.html"},
		{"node_modules", "express", "package.json"}, {"node_modules", "socket.io", "package.json"},
	} {
		rel := filepath.Join(path...)
		info, err := os.Stat(filepath.Join(app, rel))
		if err != nil || !info.Mode().IsRegular() || info.Size() == 0 {
			return rel
		}
	}
	return ""
}
func requirePayload(app string) bool {
	if rel := missingPayload(app); rel != "" {
		msg("Комплект игры распакован не полностью. Отсутствует или пуст файл:\n" + filepath.Join("Game", rel) +
			"\n\nРаспакуйте весь ZIP в новую папку и снова запустите игру. Работающая версия не остановлена.")
		return false
	}
	return true
}
func showGame(port int) {
	open(fmt.Sprintf("http://127.0.0.1:%d", port))
}
func main() {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	root, e := os.Executable()
	if e != nil {
		msg("Не удалось определить папку игры.")
		return
	}
	mode := "local"
	if strings.Contains(strings.ToLower(filepath.Base(root)), "по сети") {
		mode = "lan"
	}
	root = filepath.Dir(root)
	app := filepath.Join(root, "Game")
	local := os.Getenv("LOCALAPPDATA")
	if local == "" {
		msg("Не удалось определить папку сохранений Windows.")
		return
	}
	data := filepath.Join(local, "GymOfGods")
	if e = os.MkdirAll(filepath.Join(data, "Saves"), 0700); e != nil {
		msg("Не удалось открыть папку сохранений:\n" + data)
		return
	}
	sum := sha256.Sum256([]byte(strings.ToLower(data)))
	mx := utf(`Local\GymOfGods-` + hex.EncodeToString(sum[:8]))
	mutex, _, err := kernel.NewProc("CreateMutexW").Call(0, 1, uintptr(unsafe.Pointer(mx)))
	runtime.KeepAlive(mx)
	if mutex == 0 {
		msg("Не удалось безопасно запустить игру.")
		return
	}
	defer kernel.NewProc("CloseHandle").Call(mutex)
	state := filepath.Join(data, "server-state.txt")
	if err == syscall.Errno(183) {
		var st State
		ok := false
		for i := 0; i < 80; i++ {
			if st, ok = readState(state); ok {
				break
			}
			time.Sleep(200 * time.Millisecond)
		}
		if !ok {
			msg("Игра уже запущена, но не отвечает. Подождите несколько секунд и попробуйте ещё раз.")
			return
		}
		if st.mode == mode && request(st.port, st.token, false, portableVersion) {
			showGame(st.port)
			return
		}
		if !requirePayload(app) {
			return
		}
		question := "Игра уже запущена в другом режиме. Перезапустить сервер? Игроки ненадолго отключатся. Сохранения останутся."
		if st.mode == mode {
			question = "Запущена прежняя версия игры. Перезапустить и открыть новую сборку? Игроки ненадолго отключатся. Сохранения останутся."
		}
		if !confirm(question) {
			return
		}
		if !request(st.port, st.token, true) {
			msg("Не удалось переключить режим игры.")
			return
		}
		r, _, _ := kernel.NewProc("WaitForSingleObject").Call(mutex, 22000)
		if r != 0 && r != 0x80 {
			msg("Не удалось дождаться остановки игры.")
			return
		}
	}
	defer kernel.NewProc("ReleaseMutex").Call(mutex)
	if err != syscall.Errno(183) && !requirePayload(app) {
		return
	}
	os.Remove(state)
	defer os.Remove(state)
	portPath := filepath.Join(data, "browser-port.txt")
	preferred := ""
	if raw, err := os.ReadFile(portPath); err == nil {
		preferred = strings.TrimSpace(string(raw))
		p, e := strconv.Atoi(preferred)
		if e != nil || p < 1 || p > 65535 {
			msg("Файл настроек порта повреждён:\n" + portPath)
			return
		}
		conn, e := net.DialTimeout("tcp", fmt.Sprintf("127.0.0.1:%d", p), 300*time.Millisecond)
		if e == nil {
			conn.Close()
			msg(fmt.Sprintf("Порт %d занят другой программой. Закройте её и попробуйте ещё раз. Для сохранения входа игра не меняет порт между запусками.", p))
			return
		}
	} else if !os.IsNotExist(err) {
		msg("Не удалось прочитать настройки запуска.")
		return
	}
	var key [16]byte
	if _, e = rand.Read(key[:]); e != nil {
		msg("Не удалось безопасно запустить игру.")
		return
	}
	tok := hex.EncodeToString(key[:])
	logPath := filepath.Join(data, "launch.log")
	logs, e := os.OpenFile(logPath, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0600)
	if e != nil {
		msg("Не удалось создать журнал запуска.")
		return
	}
	defer logs.Close()
	cmd := exec.Command(filepath.Join(app, "node.exe"), filepath.Join(app, "dist-server", "portable.js"))
	cmd.Dir = app
	env := []string{}
	for _, v := range os.Environ() {
		k := strings.ToUpper(strings.SplitN(v, "=", 2)[0])
		switch k {
		case "NODE_OPTIONS", "NODE_PATH", "NODE_CHANNEL_FD", "NODE_UNIQUE_ID", "GYM_PORTABLE_TOKEN", "GYM_PORTABLE_SAVE_DIR", "GYM_PORTABLE_MODE", "GYM_PORTABLE_PORT":
			continue
		}
		env = append(env, v)
	}
	cmd.Env = append(env, "GYM_PORTABLE_TOKEN="+tok, "GYM_PORTABLE_SAVE_DIR="+filepath.Join(data, "Saves"), "GYM_PORTABLE_MODE="+mode, "GYM_PORTABLE_PORT="+preferred)
	cmd.SysProcAttr = &syscall.SysProcAttr{CreationFlags: 0x08000000, HideWindow: true}
	cmd.Stderr = logs
	stdin, e := cmd.StdinPipe()
	if e != nil {
		msg("Не удалось подготовить запуск.")
		return
	}
	defer stdin.Close()
	stdout, e := cmd.StdoutPipe()
	if e != nil {
		msg("Не удалось подготовить запуск.")
		return
	}
	if e = cmd.Start(); e != nil {
		fmt.Fprintln(logs, e)
		msg("Не удалось запустить игру. Распакуйте весь ZIP в одну папку и откройте «Играть.exe» снова.\n\nЖурнал: " + logPath)
		return
	}
	ready := make(chan int, 1)
	done := make(chan error, 1)
	go func() {
		s := bufio.NewScanner(stdout)
		for s.Scan() {
			line := s.Text()
			fmt.Fprintln(logs, line)
			if strings.HasPrefix(line, "GYM_READY ") {
				p, _ := strconv.Atoi(strings.TrimPrefix(line, "GYM_READY "))
				select {
				case ready <- p:
				default:
				}
			}
		}
		io.Copy(logs, stdout)
		done <- cmd.Wait()
	}()
	select {
	case p := <-ready:
		if !request(p, tok, false, portableVersion) {
			stdin.Close()
			msg("Игра не ответила на проверку.\nЖурнал: " + logPath)
			return
		}
		if preferred == "" {
			scratch, e := os.CreateTemp(data, ".browser-port-")
			if e != nil {
				stdin.Close()
				msg("Не удалось закрепить порт запуска.")
				return
			}
			temp := scratch.Name()
			defer os.Remove(temp)
			_, w := fmt.Fprintln(scratch, p)
			sc := scratch.Sync()
			cl := scratch.Close()
			if w != nil || sc != nil || cl != nil || os.Rename(temp, portPath) != nil {
				stdin.Close()
				msg("Не удалось сохранить порт запуска.")
				return
			}
		}
		if e = os.WriteFile(state, []byte(fmt.Sprintf("%d %s %s\n", p, tok, mode)), 0600); e != nil {
			fmt.Fprintln(logs, "Не удалось сохранить состояние запуска:", e)
		}
		showGame(p)
		<-done
	case <-done:
		msg("Игра не запустилась.\nЖурнал: " + logPath)
	case <-time.After(22 * time.Second):
		stdin.Close()
		select {
		case <-done:
		case <-time.After(2 * time.Second):
			cmd.Process.Kill()
			<-done
		}
		msg("Игра не успела запуститься.\nЖурнал: " + logPath)
	}
}
