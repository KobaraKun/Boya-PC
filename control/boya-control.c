/* boya-control.exe: mueve el raton y escribe cuando el movil controla el PC.
 *
 * Solo lo lanza Boya, solo durante una sesion aceptada en el PC, y recibe las ordenes por su entrada (nada de red).
 * Sus reglas no dependen de Boya:
 *   - No toca ninguna ventana de Boya (permisos, ajustes): el movil no puede darse permisos a si mismo.
 *   - Si alguien usa el raton o el teclado de verdad, avisa y deja de obedecer un momento: manda quien esta delante.
 *   - Ctrl + Alt + F12 en el teclado del PC lo termina al momento.
 *   - Si Boya se ha abierto como administrador no funciona: el movil no debe tener ese poder.
 *   - Al cerrarse la entrada se tira lo que quede por hacer. Entonces, o si hay un escritorio seguro (bloqueo, avisos de administrador), suelta todo lo pulsado.
 *
 * Uso: boya-control.exe <pid de Boya> <x> <y> <ancho> <alto>   (rectangulo de la pantalla compartida, en pixeles)
 * Ordenes, una por linea:  m X Y | d B X Y | u B X Y | w DY DX X Y | k VK 0/1 | t HEX | r        (X e Y de 0 a 65535)
 * Respuestas: ready | local | free | boya | denied | desktop | kill | admin
 */
#define _WIN32_WINNT 0x0A00
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define MARK 0x426F7961u            /* "Boya": marca de los eventos propios */
#define PAUSE_MS 1500               /* tras el ultimo uso real del raton o el teclado */

static DWORD boya_pid;
static LONG mon_x, mon_y, mon_w, mon_h;
static volatile LONG64 last_local = -100000;
static volatile LONG paused = 0, killed = 0;
static CRITICAL_SECTION out_lock, in_lock, q_lock;
static CONDITION_VARIABLE q_cond;
#define QN 65536
static char queue[QN][32];              /* ordenes leidas y aun sin hacer: asi cortar no espera a que se terminen */
static unsigned q_head = 0, q_tail = 0;
static BYTE keys_down[256];
static int btn_down[3];
static POINT anchor;
static int anchor_set = 0;

static void say(const char *s)
{
    EnterCriticalSection(&out_lock);
    fputs(s, stdout); fputc('\n', stdout); fflush(stdout);
    LeaveCriticalSection(&out_lock);
}

static LONG64 now_ms(void) { return (LONG64)GetTickCount64(); }

/* ---------- uso real del raton y el teclado ---------- */
static void local_used(void)
{
    last_local = now_ms();
    if (!InterlockedExchange(&paused, 1)) say("local");
}

static LRESULT CALLBACK mouse_hook(int code, WPARAM w, LPARAM l)
{
    if (code == HC_ACTION) {
        MSLLHOOKSTRUCT *m = (MSLLHOOKSTRUCT *)l;
        if (!(m->flags & LLMHF_INJECTED)) {
            if (w == WM_MOUSEMOVE) {
                /* un raton optico quieto tiembla un par de pixeles: no cuenta */
                if (!anchor_set) { anchor = m->pt; anchor_set = 1; }
                if (labs(m->pt.x - anchor.x) + labs(m->pt.y - anchor.y) > 12) { anchor = m->pt; local_used(); }
            } else local_used();
        } else { anchor = m->pt; anchor_set = 1; }
    }
    return CallNextHookEx(NULL, code, w, l);
}

static LRESULT CALLBACK key_hook(int code, WPARAM w, LPARAM l)
{
    if (code == HC_ACTION && !(((KBDLLHOOKSTRUCT *)l)->flags & LLKHF_INJECTED)) {
        /* Ctrl + Alt + F12 en el teclado de verdad: se acabo, aunque Boya no responda */
        if (((KBDLLHOOKSTRUCT *)l)->vkCode == VK_F12 && (GetAsyncKeyState(VK_CONTROL) & 0x8000) && (GetAsyncKeyState(VK_MENU) & 0x8000)) {
            InterlockedExchange(&killed, 1);
            say("kill");
            PostQuitMessage(0);
            return 1;
        }
        local_used();
    }
    return CallNextHookEx(NULL, code, w, l);
}

/* ---------- a quien va dirigido ---------- */
static int is_boya(HWND h)
{
    DWORD pid = 0;
    if (!h) return 0;
    GetWindowThreadProcessId(h, &pid);
    if (pid == boya_pid) return 1;
    h = GetAncestor(h, GA_ROOTOWNER);
    if (!h) return 0;
    GetWindowThreadProcessId(h, &pid);
    return pid == boya_pid;
}

/* La isla deja pasar los clics cuando el raton no esta sobre ella: entonces el clic es para la ventana de debajo. */
static int boya_at(POINT p)
{
    HWND h = WindowFromPoint(p);
    if (!is_boya(h)) return 0;
    return !(GetWindowLongW(GetAncestor(h, GA_ROOT), GWL_EXSTYLE) & WS_EX_TRANSPARENT);
}

/* Bloqueo de pantalla y avisos de administrador viven en otro escritorio: ahi no se manda nada. */
static int normal_desktop(void)
{
    WCHAR name[64] = L"";
    DWORD n = 0;
    int ok;
    HDESK d = OpenInputDesktop(0, FALSE, DESKTOP_READOBJECTS);
    if (!d) return 0;
    ok = GetUserObjectInformationW(d, UOI_NAME, name, sizeof(name) - sizeof(WCHAR), &n) && !lstrcmpiW(name, L"Default");
    CloseDesktop(d);
    return ok;
}

/* ---------- enviar ---------- */
static int put(INPUT *in, int n)
{
    if (SendInput((UINT)n, in, sizeof(INPUT)) == (UINT)n) return 1;
    say("denied");
    return 0;
}

static POINT to_screen(long x, long y)
{
    POINT p;
    if (x < 0) x = 0;
    if (y < 0) y = 0;
    if (x > 65535) x = 65535;
    if (y > 65535) y = 65535;
    p.x = mon_x + (LONG)(((LONG64)x * (mon_w - 1) + 32767) / 65535);
    p.y = mon_y + (LONG)(((LONG64)y * (mon_h - 1) + 32767) / 65535);
    return p;
}

static int move_to(POINT p)
{
    INPUT i;
    LONG vx = GetSystemMetrics(SM_XVIRTUALSCREEN), vy = GetSystemMetrics(SM_YVIRTUALSCREEN);
    LONG vw = GetSystemMetrics(SM_CXVIRTUALSCREEN), vh = GetSystemMetrics(SM_CYVIRTUALSCREEN);
    if (vw < 2 || vh < 2) return 0;
    memset(&i, 0, sizeof(i));
    i.type = INPUT_MOUSE;
    /* +mitad de pixel: Windows trunca al volver a pixeles */
    i.mi.dx = (LONG)(((LONG64)(p.x - vx) * 65536 + 32768) / vw);
    i.mi.dy = (LONG)(((LONG64)(p.y - vy) * 65536 + 32768) / vh);
    i.mi.dwFlags = MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK;
    i.mi.dwExtraInfo = MARK;
    return put(&i, 1);
}

static void button(int b, int down)
{
    static const DWORD f[3][2] = { { MOUSEEVENTF_LEFTUP, MOUSEEVENTF_LEFTDOWN }, { MOUSEEVENTF_RIGHTUP, MOUSEEVENTF_RIGHTDOWN }, { MOUSEEVENTF_MIDDLEUP, MOUSEEVENTF_MIDDLEDOWN } };
    INPUT i;
    memset(&i, 0, sizeof(i));
    i.type = INPUT_MOUSE;
    i.mi.dwFlags = f[b][down ? 1 : 0];
    i.mi.dwExtraInfo = MARK;
    if (put(&i, 1)) btn_down[b] = down;
}

static int extended(int vk)
{
    switch (vk) {
    case VK_LEFT: case VK_RIGHT: case VK_UP: case VK_DOWN: case VK_HOME: case VK_END: case VK_PRIOR: case VK_NEXT:
    case VK_INSERT: case VK_DELETE: case VK_LWIN: return 1;
    }
    return 0;
}

/* Lista cerrada: letras, numeros, funciones, edicion, flechas y modificadores. */
static int allowed_key(int vk)
{
    if ((vk >= 'A' && vk <= 'Z') || (vk >= '0' && vk <= '9') || (vk >= VK_F1 && vk <= VK_F12)) return 1;
    switch (vk) {
    case VK_BACK: case VK_TAB: case VK_RETURN: case VK_SHIFT: case VK_CONTROL: case VK_MENU: case VK_ESCAPE: case VK_SPACE:
    case VK_PRIOR: case VK_NEXT: case VK_END: case VK_HOME: case VK_LEFT: case VK_UP: case VK_RIGHT: case VK_DOWN:
    case VK_INSERT: case VK_DELETE: case VK_LWIN: return 1;
    }
    return 0;
}

static void key(int vk, int down)
{
    INPUT i;
    memset(&i, 0, sizeof(i));
    i.type = INPUT_KEYBOARD;
    i.ki.wVk = (WORD)vk;
    i.ki.wScan = (WORD)MapVirtualKeyW((UINT)vk, MAPVK_VK_TO_VSC);
    i.ki.dwFlags = (down ? 0 : KEYEVENTF_KEYUP) | (extended(vk) ? KEYEVENTF_EXTENDEDKEY : 0);
    i.ki.dwExtraInfo = MARK;
    if (put(&i, 1)) keys_down[vk] = (BYTE)down;
}

static void unicode_char(unsigned long cp)
{
    INPUT i[4];
    WORD u[2];
    int n = 0, k;
    if (cp > 0x10FFFF || (cp >= 0xD800 && cp <= 0xDFFF) || cp < 0x20 || (cp >= 0x7F && cp < 0xA0)) return;
    if (cp >= 0x10000) { cp -= 0x10000; u[n++] = (WORD)(0xD800 + (cp >> 10)); u[n++] = (WORD)(0xDC00 + (cp & 0x3FF)); } else u[n++] = (WORD)cp;
    memset(i, 0, sizeof(i));
    for (k = 0; k < n; k++) {
        i[k].type = i[n + k].type = INPUT_KEYBOARD;
        i[k].ki.wScan = i[n + k].ki.wScan = u[k];
        i[k].ki.dwFlags = KEYEVENTF_UNICODE;
        i[n + k].ki.dwFlags = KEYEVENTF_UNICODE | KEYEVENTF_KEYUP;
        i[k].ki.dwExtraInfo = i[n + k].ki.dwExtraInfo = MARK;
    }
    put(i, n * 2);
}

static void release_all(void)
{
    int i;
    for (i = 0; i < 3; i++) if (btn_down[i]) button(i, 0);
    for (i = 0; i < 256; i++) if (keys_down[i]) key(i, 0);
}

/* ---------- ordenes ---------- */
static void order(char *s)
{
    long a = 0, b = 0, c = 0, d = 0;
    unsigned long cp;
    POINT p;
    char op = s[0];

    if (op == 'r') { release_all(); return; }
    if (killed) return;
    if (paused) { release_all(); return; }
    if (!normal_desktop()) { release_all(); say("desktop"); return; }

    switch (op) {
    case 'm':
        if (sscanf(s + 1, "%ld %ld", &a, &b) == 2) move_to(to_screen(a, b));
        break;
    case 'd':
        if (sscanf(s + 1, "%ld %ld %ld", &a, &b, &c) != 3 || a < 0 || a > 2) break;
        p = to_screen(b, c);
        if (!move_to(p)) break;
        /* se mira donde esta de verdad el raton, no donde deberia estar */
        if (!GetCursorPos(&p) || boya_at(p)) { say("boya"); break; }
        button((int)a, 1);
        break;
    case 'u':
        if (sscanf(s + 1, "%ld %ld %ld", &a, &b, &c) != 3 || a < 0 || a > 2 || !btn_down[a]) break;
        move_to(to_screen(b, c));
        /* soltar algo arrastrado encima de Boya tampoco vale: se suelta donde estaba el clic, sin entregarselo */
        if (GetCursorPos(&p) && boya_at(p)) { key(VK_ESCAPE, 1); key(VK_ESCAPE, 0); say("boya"); }
        button((int)a, 0);
        break;
    case 'w': {
        INPUT i[2];
        int n = 0;
        if (sscanf(s + 1, "%ld %ld %ld %ld", &a, &b, &c, &d) != 4 || a < -2400 || a > 2400 || b < -2400 || b > 2400) break;
        if (!move_to(to_screen(c, d))) break;
        if (!GetCursorPos(&p) || boya_at(p)) { say("boya"); break; }
        memset(i, 0, sizeof(i));
        if (a) { i[n].type = INPUT_MOUSE; i[n].mi.mouseData = (DWORD)a; i[n].mi.dwFlags = MOUSEEVENTF_WHEEL; i[n++].mi.dwExtraInfo = MARK; }
        if (b) { i[n].type = INPUT_MOUSE; i[n].mi.mouseData = (DWORD)b; i[n].mi.dwFlags = MOUSEEVENTF_HWHEEL; i[n++].mi.dwExtraInfo = MARK; }
        if (n) put(i, n);
        break;
    }
    case 'k':
        if (sscanf(s + 1, "%ld %ld", &a, &b) != 2 || a < 0 || a > 255 || !allowed_key((int)a)) break;
        if (b && is_boya(GetForegroundWindow())) { say("boya"); break; }
        if (!b && !keys_down[a]) break;
        key((int)a, b ? 1 : 0);
        break;
    case 't':
        if (sscanf(s + 1, "%lx", &cp) != 1) break;
        if (is_boya(GetForegroundWindow())) { say("boya"); break; }
        unicode_char(cp);
        break;
    }
}

/* Hace las ordenes de una en una. */
static DWORD WINAPI worker(LPVOID unused)
{
    char line[32];
    (void)unused;
    for (;;) {
        EnterCriticalSection(&q_lock);
        while (q_head == q_tail && !killed) SleepConditionVariableCS(&q_cond, &q_lock, INFINITE);
        if (killed) { LeaveCriticalSection(&q_lock); return 0; }
        memcpy(line, queue[q_head % QN], sizeof(line));
        q_head++;
        LeaveCriticalSection(&q_lock);
        EnterCriticalSection(&in_lock);
        if (!killed) order(line);
        LeaveCriticalSection(&in_lock);
    }
}

/* Solo lee, siempre al dia: en cuanto Boya cierra la entrada se entera, aunque queden ordenes. */
static DWORD WINAPI reader(LPVOID main_thread)
{
    char line[32];
    size_t n = 0;
    int c, skip = 0, full = 0;
    while (!full && (c = getchar()) != EOF) {
        if (c == '\n') {
            if (!skip && n) {
                line[n] = 0;
                EnterCriticalSection(&q_lock);
                if (q_tail - q_head >= QN) full = 1;      /* nadie escribe tanto: se corta */
                else { memcpy(queue[q_tail % QN], line, n + 1); q_tail++; }
                LeaveCriticalSection(&q_lock);
                WakeConditionVariable(&q_cond);
            }
            n = 0; skip = 0;
        } else if (n < sizeof(line) - 1) line[n++] = (char)c;
        else skip = 1;                     /* linea demasiado larga: se ignora entera */
    }
    InterlockedExchange(&killed, 1);
    WakeAllConditionVariable(&q_cond);
    PostThreadMessageW((DWORD)(DWORD_PTR)main_thread, WM_QUIT, 0, 0);
    return 0;
}

static int elevated(void)
{
    HANDLE t;
    TOKEN_ELEVATION e;
    DWORD n = 0;
    int r = 1;                             /* ante la duda, no */
    if (!OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &t)) return 1;
    if (GetTokenInformation(t, TokenElevation, &e, sizeof(e), &n)) r = e.TokenIsElevated != 0;
    CloseHandle(t);
    return r;
}

static HHOOK hm, hk;

/* Windows quita estos avisos sin decir nada si alguna vez tardan (PC muy cargado): se ponen de nuevo cada pocos segundos. */
static int set_hooks(void)
{
    HHOOK m = SetWindowsHookExW(WH_MOUSE_LL, mouse_hook, GetModuleHandleW(NULL), 0);
    HHOOK k = SetWindowsHookExW(WH_KEYBOARD_LL, key_hook, GetModuleHandleW(NULL), 0);
    if (hm) UnhookWindowsHookEx(hm);
    if (hk) UnhookWindowsHookEx(hk);
    hm = m; hk = k;
    return m && k;
}

int main(int argc, char **argv)
{
    typedef BOOL (WINAPI *dpi_t)(HANDLE);
    dpi_t dpi;
    MSG msg;
    UINT_PTR timer;
    int ticks = 0;

    if (argc != 6) return 2;
    boya_pid = strtoul(argv[1], NULL, 10);
    mon_x = strtol(argv[2], NULL, 10); mon_y = strtol(argv[3], NULL, 10);
    mon_w = strtol(argv[4], NULL, 10); mon_h = strtol(argv[5], NULL, 10);
    if (!boya_pid || mon_w < 16 || mon_h < 16) return 2;
    dpi = (dpi_t)(void *)GetProcAddress(GetModuleHandleA("user32.dll"), "SetProcessDpiAwarenessContext");
    if (!dpi || !dpi((HANDLE)-4)) SetProcessDPIAware();
    InitializeCriticalSection(&out_lock);
    InitializeCriticalSection(&in_lock);
    InitializeCriticalSection(&q_lock);
    InitializeConditionVariable(&q_cond);
#ifndef PRUEBAS                            /* Wine siempre dice que es administrador */
    if (elevated()) { say("admin"); return 4; }
#else
    (void)elevated;
#endif
    PeekMessageW(&msg, NULL, WM_USER, WM_USER, PM_NOREMOVE);
    if (!set_hooks()) return 3;            /* sin saber si alguien usa el PC, no se controla */
    say("ready");
    CloseHandle(CreateThread(NULL, 0, worker, NULL, 0, NULL));
    CloseHandle(CreateThread(NULL, 0, reader, (LPVOID)(DWORD_PTR)GetCurrentThreadId(), 0, NULL));
    timer = SetTimer(NULL, 0, 100, NULL);
    while (GetMessageW(&msg, NULL, 0, 0) > 0) {
        if (msg.message == WM_TIMER && msg.wParam == timer) {
            if (++ticks % 30 == 0 && !set_hooks()) break;
            if (paused) {
                /* sin esperar: el otro hilo puede estar enviando, y Windows le hace pasar antes por este */
                if (TryEnterCriticalSection(&in_lock)) { release_all(); LeaveCriticalSection(&in_lock); }
                if (now_ms() - last_local > PAUSE_MS) { InterlockedExchange(&paused, 0); say("free"); }
            }
        }
        DispatchMessageW(&msg);
    }
    InterlockedExchange(&killed, 1);
    UnhookWindowsHookEx(hm);               /* antes de esperar al otro hilo: sus envios pasan por aqui */
    UnhookWindowsHookEx(hk);
    EnterCriticalSection(&in_lock);
    release_all();
    return 0;
}
