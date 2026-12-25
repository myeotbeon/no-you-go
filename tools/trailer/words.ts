import { WORDS } from '../../src/sound/words.ts'

/** What the narrator has to be able to say, on top of the words the game already knows. Same spelling as in src/sound/words.ts. */
const SPELLED = `
alone AX L OW1 N|at AE T|anybody EH1 N IY B AA D IY|around AX R AW1 N D|awkward AO1 K W ER D|booth B UW1 TH|behind B IH HH AY1 N D
button B AH1 T AX N|came K EY1 M|cannot K AE1 N AA T|channel CH AE1 N AX L|cloud K L AW1 D|clouds K L AW1 D Z|doesn't D AH1 Z AX N T
eight EY1 T|eighty EY1 T IY|else EH1 L S|every EH1 V R IY|everybody's EH1 V R IY B AA D IY Z|file F AY1 L|fine F AY1 N
finish F IH1 N IH SH|five F AY1 V|four F AO1 R|friends F R EH1 N D Z|charge CH AA1 R JH|stay S T EY1|from F R AH1 M|end EH1 N D|game G EY1 M|games G EY1 M Z|gets G EH1 T S
goes G OW1 Z|happens HH AE1 P AX N Z|heard HH ER1 D|hour AW1 ER|hours AW1 ER Z|isn't IH1 Z AX N T|keep K IY1 P|key K IY1|keyboard K IY1 B AO R D
keys K IY1 Z|line L AY1 N|listening L IH1 S AX N IH NG|minute M IH1 N AX T|moment M OW1 M AX N T|most M OW1 S T|needs N IY1 D Z|network N EH1 T W ER K
nobody N OW1 B AA D IY|nobody's N OW1 B AA D IY Z|nobody'd N OW1 B AA D IY D|once W AH1 N S|only OW1 N L IY|other AH1 DH ER|own OW1 N|party P AA1 R T IY
people P IY1 P AX L|playing P L EY1 IH NG|plays P L EY1 Z|player P L EY1 ER|players P L EY1 ER Z|press P R EH1 S|presses P R EH1 S IH Z|pressing P R EH1 S IH NG
ready R EH1 D IY|red R EH1 D|round R AW1 N D|screen S K R IY1 N|second S EH1 K AX N D|seconds S EH1 K AX N D Z|sentence S EH1 N T AX N S|seventy S EH1 V AX N T IY
sit S IH1 T|sits S IH1 T S|six S IH1 K S|slowly S L OW1 L IY|somebody S AH1 M B AA D IY|somewhere S AH1 M W EH R|start S T AA1 R T|starts S T AA1 R T S|stop S T AA1 P
table T EY1 B AX L|talk T AO1 K|talking T AO1 K IH NG|teach T IY1 CH|teaches T IY1 CH IH Z|teams T IY1 M Z|teammates T IY1 M EY T S|then DH EH1 N|these DH IY1 Z|time T AY1 M
turn T ER1 N|turns T ER1 N Z|voice V OY1 S|voices V OY1 S IH Z|whole HH OW1 L|when W EH1 N|while W AY1 L|with W IH1 DH|you've Y UW1 V|video V IH1 D IY OW
say S EY1|says S EH1 Z|see S IY1|want W AA1 N T|louder L AW1 D ER|hands HH AE1 N D Z|learn L ER1 N|minutes M IH1 N AX T S|nine N AY1 N|made M EY1 D|computed K AX M P Y UW1 T IH D
recorded R IH K AO1 R D IH D|recordings R IH K AO1 R D IH NG Z|everything EH1 V R IY TH IH NG|again AX G EH1 N|or AO R|by B AY|has HH AE Z|have HH AE V|its IH T S|them DH EH M
over OW1 V ER|gone G AO1 N|both B OW1 TH|neither N IY1 DH ER|either IY1 DH ER|somewhere S AH1 M W EH R|higher HH AY1 ER|up AH1 P|goes G OW1 Z|first F ER1 S T|lets L EH1 T S|before B IH F AO1 R|between B IH T W IY1 N
burns B ER1 N Z|counts K AW1 N T S|double D AH1 B AX L|trick T R IH1 K|tells T EH1 L Z|went W EH1 N T|screens S K R IY1 N Z|later L EY1 T ER|best B EH1 S T|microphone M AY1 K R AX F OW N|half HH AE1 F|empty EH1 M P T IY|chairs CH EH1 R Z|chair CH EH1 R
train T R EY1 N|aim EY1 M|takes T EY1 K S|match M AE1 CH|call K AO1 L|needed N IY1 D AX D|talks T AO1 K S|listens L IH1 S AX N Z|purpose P ER1 P AX S|tutorial T UW T AO1 R IY AX L|beat B IY1 T|others AH1 DH ER Z
pictures P IH1 K CH ER Z|agent EY1 JH AX N T|writes R AY1 T S|editor EH1 D IH T ER|word W ER1 D|told T OW1 L D|link L IH1 NG K|last L AE1 S T|recording R IH K AO1 R D IH NG`

for (const entry of SPELLED.trim().split(/[|\n]/)) {
  const [word, ...sounds] = entry.trim().split(' ')
  ;(WORDS as Map<string, readonly string[]>).set(word as string, sounds)
}
