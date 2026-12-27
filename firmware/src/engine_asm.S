; Refresh interrupt and frame conversion, cycle-counted. See engine.h for the C side.
; Do not add, remove or reorder instructions between the "T" marks without redoing the sums in the comments.
#define __SFR_OFFSET 0
#include <avr/io.h>
#include "config.h"

#define P    r24        // value for PORTB: data bit, OE and latch, clock always 0
#define V    r25        // byte being shifted
#define CLK  r18        // clock mask, written to PINB it toggles the clock
#define O_OE 4
#define O_LATCH 8

; ---- shift 10 bytes, bit 7 first. 4 cycles per bit: data and clock-low together, clock rises 2 cycles later,
; stays high 2 cycles. 340 cycles from the first instruction to the last clock rise, 341 with an OE switch.
; cut = bit number 0..79 at which OE goes high: that edge ends 6 + 34*(cut/8) + 4*(cut%8) cycles after the start.
.macro SHIFT ptr, cut=-1
  ld    V, \ptr+
  bst   V, 7
  bld   P, 1
  .set  n, 0
  .rept 10
    .irp b, 6, 5, 4, 3, 2, 1, 0
      .if n == \cut
  ori   P, O_OE
      .endif
  out   PORTB, P
  bst   V, \b
  out   PINB, CLK
  bld   P, 1
      .set n, n + 1
    .endr
    .if n == \cut
  ori   P, O_OE
    .endif
  out   PORTB, P
    .set n, n + 1
    .if n < 80
  ld    V, \ptr+
  out   PINB, CLK
  bst   V, 7
  bld   P, 1
    .else
  nop
  out   PINB, CLK
    .endif
  .endr
.endm
; ---- latch: rises 4 cycles after the last clock rise, high for 3. off = PORTB bits dropped together with the latch
.macro LATCH off=O_LATCH
  nop
  out   PORTB, P
  ori   P, O_LATCH
  out   PORTB, P        ; latch rises
  nop
  andi  P, ~(\off)
  out   PORTB, P        ; latch falls
.endm
.macro WAIT cycles      ; uses V, 3 cycles per turn
  ldi   V, (\cycles) / 3
1: dec  V
  brne  1b
  .if (\cycles) % 3 == 1
  nop
  .endif
  .if (\cycles) % 3 == 2
  rjmp  .+0
  .endif
.endm

; Bit-angle modulation, 8 planes, 1 unit = 64 cycles = 4 us. Per layer 4 interrupts:
;   #1..#3 shift plane 6, 5, 4 while the plane before is showing, then latch.
;   #4     shifts plane 3, then stays for planes 2, 1, 0 and plane 7 of the next layer, because these are over before
;          an interrupt could come round. OE cuts planes 2, 1, 0 off at the exact cycle in the middle of the next shift.
; Showing time: 8192 4096 2048 1024 512 256 128 64 cycles. One layer = 278 ticks of 64 cycles = 17792 cycles.
.section .text
.global TIMER2_COMPA_vect
TIMER2_COMPA_vect:
  push  P
  in    P, SREG
  push  P
  push  V
  push  r26
  push  r27
  push  CLK
  lds   r26, scanPtr
  lds   r27, scanPtr + 1
  ldi   P, 0
  ldi   CLK, 1 << 5
  SHIFT X
  LATCH
  in    V, GPIOR0       ; 127 63 31 15: interrupts 1..4 of the layer
  lsr   V
  cpi   V, 7
  breq  tail
  out   GPIOR0, V
  sts   OCR2A, V        ; 64, 32, 16 ticks to the next interrupt
  sts   scanPtr, r26
  sts   scanPtr + 1, r27
leave:
  pop   CLK
  pop   r27
  pop   r26
  pop   V
  pop   P
  out   SREG, P
  pop   P
  reti

; T = 0 at the latch edge of plane 3. The branch gets here at T + 8.
tail:
  push  r30
  push  r31             ; 12
  ldi   V, TAIL_TICKS - 1
  sts   OCR2A, V        ; 15
  ldi   V, 127
  out   GPIOR0, V       ; 17
  movw  r30, r26
  adiw  r30, 30         ; 20  next layer = right behind planes 2, 1, 0
  in    V, GPIOR1
  lsl   V               ; 22  layer bit, 0x80 = was the top one
  brmi  top             ; 23 / 24
  WAIT  43
  in    V, GPIOR1
  lsl   V
  rjmp  same            ; 70 
top:
  lds   r30, passes
  inc   r30
  sts   passes, r30     ; 29
  lds   r31, swapPending
  lds   r30, subPass    ; 33  passes since the last frame change, stops at FRAME_PASSES
  cpi   r30, FRAME_PASSES - 1
  brsh  1f              ; 35 / 36
  inc   r30
  rjmp  4f              ; 38
1: ldi  r30, FRAME_PASSES - 1
  tst   r31
  brne  2f              ; 39 / 40
  rjmp  5f              ; 41
2: lds  r30, showBuf    ; 42
  ldi   r31, 1
  eor   r30, r31
  sts   showBuf, r30    ; 46
  ldi   r30, 0
  sts   swapPending, r30 ; 49
  rjmp  3f              ; 51
4: nop                  ; 39
  rjmp  .+0             ; 41
5: rjmp .+0             ; 43
  rjmp  .+0
  rjmp  .+0
  rjmp  .+0
  rjmp  .+0             ; 51
3: sts  subPass, r30    ; 53
  lds   V, showBuf      ; 55
  ldi   r30, lo8(planes)
  ldi   r31, hi8(planes)
  sbrc  V, 0
  subi  r30, lo8(-400)
  sbrc  V, 0
  sbci  r31, hi8(-400)  ; 61
  ldi   V, 4            ; 62
  rjmp  .+0
  rjmp  .+0
  rjmp  .+0
  nop
  nop                   ; 70
same:
  out   GPIOR1, V       ; 71
  WAIT  97              ; 168
  SHIFT X               ; plane 2
  LATCH                 ; latch edge at T + 512: plane 2 starts. Here T + 515
  nop
  SHIFT X, 58           ; plane 1. OE high at 516 + 6 + 238 + 8 = 768: plane 2 had 256
  LATCH O_LATCH|O_OE    ; OE low at 516 + 348 = 864
  SHIFT X, 29           ; plane 0. OE high at 864 + 6 + 102 + 20 = 992: plane 1 had 128
  LATCH O_LATCH|O_OE    ; OE low at 1212
  SHIFT Z, 14           ; plane 7 of the next layer. OE high at 1212 + 6 + 34 + 24 = 1276: plane 0 had 64
                        ; 1553
  WAIT  704             ; 2257  dark: makes the refresh 180 Hz
  WAIT  90              ; 2347  old layer still on: lets the wires run empty, so nothing ghosts into the next one
  in    r26, PORTD
  andi  r26, 0x83       ; keep D7 and the serial pins
  out   PORTD, r26      ; 2350  all layers off, 1074 cycles (67 us) after the outputs
  LATCH                 ; 2357
  WAIT  30              ; 2387
  in    V, GPIOR1
  or    r26, V
  out   PORTD, r26      ; 2390  next layer on, 40 cycles after the last one went off
  WAIT  40              ; 2430
  andi  P, ~O_OE
  out   PORTB, P        ; 2432  outputs on. 2432 + 8192 = 166 ticks = TAIL_TICKS
  sts   scanPtr, r30
  sts   scanPtr + 1, r31
  pop   r31
  pop   r30
  rjmp  leave

; ---------------- frame conversion ----------------
; uint16_t readLayer(const uint8_t *src, uint8_t *lv): colours of one layer -> 75 brightness levels in shift order.
; src = &px[0][0][z][0]. Returns the sum of the levels. This is where the wiring map lives:
; byte 0..4 = front chips, column x = byte, outputs Q1..Q7 (Q0 unused); byte 5..9 = back chips, x = 9 - byte, Q0..Q7.
; Slots 1, 3 and 5 (y = 4, 2, 0) are wired B G R, slots 2 and 4 R G B.
.macro LV off
  ldd   r30, Y + \off
  lpm   r0, Z
  st    X+, r0
  add   r20, r0
  adc   r21, r1
.endm
.global readLayer
readLayer:
  push  r28
  push  r29
  movw  r28, r24
  movw  r26, r22
  ldi   r20, 0
  ldi   r21, 0
  ldi   r31, hi8(LEVEL)
  ldi   r22, 5
1: LV   30              ; y2 R
  LV    15              ; y1 R G B
  LV    16
  LV    17
  LV    2               ; y0 B G R
  LV    1
  LV    0
  subi  r28, lo8(-75)
  sbci  r29, hi8(-75)
  dec   r22
  brne  1b
  ldi   r22, 5
2: subi r28, 75
  sbci  r29, 0
  LV    62              ; y4 B G R
  LV    61
  LV    60
  LV    45              ; y3 R G B
  LV    46
  LV    47
  LV    32              ; y2 B G
  LV    31
  dec   r22
  brne  2b
  movw  r24, r20
  pop   r29
  pop   r28
  ret

; void writeLayer(const uint8_t *lv, uint8_t *dst, uint8_t scale): 75 levels -> 8 planes of 10 bytes, plane 7 first.
; Every level is multiplied by (scale + 1) / 256.
.macro TURN             ; one level into bit 7 of the 8 plane bytes
  ld    r25, X+
  mul   r25, r24
  add   r0, r25
  adc   r1, r15
  .irp  r, 16, 17, 18, 19, 20, 21, 22, 23
  lsl   r1
  ror   r\r
  .endr
.endm
.macro STORE
  std   Z + 10, r17
  std   Z + 20, r18
  std   Z + 30, r19
  st    Z+, r16
  std   Y + 10, r21
  std   Y + 20, r22
  std   Y + 30, r23
  st    Y+, r20
.endm
.global writeLayer
writeLayer:
  push  r14
  push  r15
  push  r16
  push  r17
  push  r28
  push  r29
  movw  r26, r24
  movw  r30, r22
  movw  r28, r22
  adiw  r28, 40
  mov   r24, r20
  clr   r15
  ldi   r25, 5
  mov   r14, r25
1:
  .irp  r, 16, 17, 18, 19, 20, 21, 22, 23
  ldi   r\r, 0
  .endr
  .rept 7
  TURN
  .endr
  STORE
  dec   r14
  breq  3f
  rjmp  1b
3: ldi  r25, 5
  mov   r14, r25
2:
  .rept 8
  TURN
  .endr
  STORE
  dec   r14
  breq  4f
  rjmp  2b
4: clr  r1
  pop   r29
  pop   r28
  pop   r17
  pop   r16
  pop   r15
  pop   r14
  ret

; void fadeAll(uint8_t keep): every colour * keep / 256, always reaches 0
.global fadeAll
fadeAll:
  mov   r22, r24
  ldi   r30, lo8(px)
  ldi   r31, hi8(px)
  ldi   r25, 75
1:
  .rept 5
  ld    r24, Z
  mul   r24, r22
  st    Z+, r1
  .endr
  dec   r25
  brne  1b
  clr   r1
  ret

; void clearAll()
.global clearAll
clearAll:
  ldi   r30, lo8(px)
  ldi   r31, hi8(px)
  ldi   r25, 25
1:
  .rept 15
  st    Z+, r1
  .endr
  dec   r25
  brne  1b
  ret

; colour value -> brightness level, round(v * v / 255). One page, so the low address byte is the value.
.section .progmem.data, "a", @progbits
.balign 256
.global LEVEL
LEVEL:
  .set  v, 0
  .rept 256
  .byte (v * v + 127) / 255
  .set  v, v + 1
  .endr
