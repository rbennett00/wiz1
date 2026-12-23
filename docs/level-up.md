# Why young characters lose stats

## Finding

The level-up rule allows occasional losses. The IBM PC random-number
routine discards most of the value it computes, making low rolls unusually
common. This affects the age test even when the character record is valid.

The [level-up fix](../patches/level-up/) changes only the local age roll.
The shared generator experiment below is included for comparison.

In the local source tree, see `work/pcode/16-CASTLE.pasm` at 0xDF22 and
`work/pascal/CASTLE/attributes.pas` for a first semantic reconstruction.
The Pascal fragment uses descriptive helper names and needs the surrounding
types and routines before it can compile. The [executable model](../src/level-up.mjs)
tracks the attribute changes and the early exit, omitting UI side effects.

## Control flow

CASTLE 31 increments level at word 66 and calls CASTLE 37 at disk offset
0xE016. Procedure 37 checks each of six attributes in order.

1. Skip the attribute when the first random word modulo 4 equals zero.
2. Compare the next word modulo 130 with completed years (weeks divided
   by 52, rounded down). A strictly smaller roll enters the loss branch.
3. On this branch always draw another word. A stat of 18 resists loss
   unless the word modulo 6 equals 4. Otherwise subtract one.
4. If vitality reaches 2, procedure 39 sets LOST, clears HP and exits
   before the packed write. On the gain branch, add one unless already at 18.

The three calls at 0xDF2F, 0xDF4B and 0xDF66 reach WIZARDRY 34 at 0x147A.
That wrapper reads device 13, operation 10. The read table at interpreter
offset 0x134E points to the native routine at 0x221E.

## Shared generator experiment

The routine combines four state words. At interpreter offset 0x2293 the
last XOR writes the mixture to BX. The next two instructions mask and store
AX, so only bits selected by 0x700F survive. This limits results to 128
values. Only 44 remainders modulo 130 are possible, in ranges 0–21 and 66–87.

Changing the last XOR from `XOR BX,AX` to `XOR AX,BX` would keep the mixture
in the register that gets returned. The experiment changes one in-memory
byte at interpreter offset 0x2294 (base disk 0x33A94) from D8 to C3.
This experiment runs entirely in memory. The original author’s intent remains unknown.

## Reproduce the comparison

Run `node tools/level-up.mjs`. The harness interprets the handler's 8086
instructions and compares every return value with the independent arithmetic
model. It starts from the four on-disk state words, takes 65,536 consecutive
draws without input or timing changes, and confirms that the state repeats.
At every starting phase it simulates one complete level-up at age 18, with
all six stats starting at 10. Repeated phases are counted. A skip consumes
one draw, a gain takes two and a loss takes three. Each stat therefore starts
where the preceding one left off. Correlations between draws cause the
rates to differ slightly by position.

| Stat | Original loss rate | Level-up fix | Shared generator experiment |
| --- | ---: | ---: | ---: |
| Strength | 34.08% | 10.62% | 10.33% |
| IQ | 35.47% | 10.42% | 10.42% |
| Piety | 36.99% | 11.87% | 10.11% |
| Vitality | 37.08% | 11.33% | 10.28% |
| Agility | 36.91% | 10.99% | 10.33% |
| Luck | 36.43% | 11.21% | 10.38% |

The [regression tests](../tests/patch-level-up.test.mjs) also repeat the
comparison at the stat cap of 18, checking that each attribute can still
lose a point and none can exceed the cap.

Independent uniform draws would give 3/4 × 18/130, about 10.38%. Actual
gameplay can perturb the state through input and timing. These numbers
describe the controlled experiment only.
