; Serial receive interrupt: 45 cycles, so the refresh interrupt can start at most that much late.
; The refresh interrupt itself keeps this one waiting for up to 177 us. A byte takes 260 us and the chip holds two: nothing gets lost.
#define __SFR_OFFSET 0
#include <avr/io.h>
.section .text
.global USART_RX_vect
USART_RX_vect:
  push  r30
  in    r30, SREG
  push  r30
  push  r31
  push  r24
  lds   r24, UDR0
  in    r30, GPIOR2     ; bytes in rxBuf
  cpi   r30, 100        ; RX_BYTES: full, the byte is dropped
  brsh  1f
  ldi   r31, 0
  subi  r30, lo8(-(rxBuf))
  sbci  r31, hi8(-(rxBuf))
  st    Z, r24
  in    r30, GPIOR2
  inc   r30
  out   GPIOR2, r30
1:
  pop   r24
  pop   r31
  pop   r30
  out   SREG, r30
  pop   r30
  reti
