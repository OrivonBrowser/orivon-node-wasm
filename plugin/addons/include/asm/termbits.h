/* The kernel's own terminal settings, which a program takes to set a speed that has no name (TCGETS2, BOTHER). The C library brings no such header.
 * The layout and the numbers are those of Linux's asm-generic one; the rest is what <termios.h> has, which may be read beside this one here. */
#ifndef _ORIVON_ADDON_ASM_TERMBITS_H
#define _ORIVON_ADDON_ASM_TERMBITS_H
#include <sys/ioctl.h>
#include <termios.h>

struct termios2 {
	tcflag_t c_iflag, c_oflag, c_cflag, c_lflag;
	cc_t c_line;
	cc_t c_cc[19];
	speed_t c_ispeed, c_ospeed;
};

#ifndef BOTHER
#define BOTHER 0010000
#endif
#ifndef TCGETS2
#define TCGETS2 0x802c542a
#define TCSETS2 0x402c542b
#define TCSETSW2 0x402c542c
#define TCSETSF2 0x402c542d
#endif
#endif
