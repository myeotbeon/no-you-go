/**
 * How to pronounce every word in the script, in ARPAbet. 1 marks the stressed vowel.
 * A test makes sure that nobody is ever handed a line they cannot say.
 */
const SPELLED = `
a AX|about AX B AW1 T|add AE1 D|after AE1 F T ER|again AX G EH1 N|all AO1 L|already AO L R EH1 D IY|alright AO L R AY1 T
also AO1 L S OW|always AO1 L W EY Z|am AE1 M|an AX N|and AX N D|another AX N AH1 DH ER|are AA1 R|as AE Z|back B AE1 K
bad B AE1 D|be B IY1|behind B IH HH AY1 N D|believe B IH L IY1 V|bigger B IH1 G ER|broke B R OW1 K|bug B AH1 G
build B IH1 L D|can K AE N|catch K AE1 CH|check CH EH1 K|clearly K L IH1 R L IY|did D IH1 D|ditto D IH1 T OW|do D UW1
don't D OW1 N T|done D AH1 N|down D AW1 N|evening IY1 V N IH NG|everybody EH1 V R IY B AA D IY|everyone EH1 V R IY W AH N
exactly IH G Z AE1 K T L IY|excuse IH K S K Y UW1 Z|explain IH K S P L EY1 N|fall F AO1 L|faster F AE1 S T ER|fire F AY1 ER
first F ER1 S T|fix F IH1 K S|follow F AA1 L OW|footsteps F UH1 T S T EH P S|for F AO R|froze F R OW1 Z|funny F AH1 N IY
get G EH1 T|go G OW1|going G OW1 IH NG|good G UH1 D|great G R EY1 T|had HH AE1 D|he's HH IY Z|hear HH IH1 R|hello HH AX L OW1
help HH EH1 L P|here HH IH1 R|here's HH IH1 R Z|hi HH AY1|hold HH OW1 L D|i AY1|i'll AY1 L|i'm AY1 M|idea AY D IY1 AX|if IH1 F
in IH1 N|incoming IH1 N K AH M IH NG|indexing IH1 N D EH K S IH NG|is IH Z|it IH T|it's IH T S|know N OW1|lagging L AE1 G IH NG
lane L EY1 N|late L EY1 T|left L EH1 F T|let L EH1 T|let's L EH1 T S|listen L IH1 S AX N|loading L OW1 D IH NG|long L AO1 NG|look L UH1 K
looks L UH1 K S|low L OW1|machine M AX SH IY1 N|mad M AE1 D|made M EY1 D|may M EY1|maybe M EY1 B IY|me M IY1|merge M ER1 JH
mic M AY1 K|mic's M AY1 K S|might M AY1 T|miss M IH1 S|more M AO1 R|moving M UW1 V IH NG|my M AY|next N EH1 K S T|nice N AY1 S
no N OW1|not N AA1 T|nothing N AH1 TH IH NG|now N AW1|of AX V|oh OW1|okay OW K EY1|on AA1 N|one W AH1 N|ooh UW1
opinion AX P IH1 N Y AX N|out AW1 T|picture P IH1 K CH ER|please P L IY1 Z|plus P L AH1 S|present P R EH1 Z AX N T
probably P R AA1 B AX B L IY|push P UH1 SH|quick K W IH1 K|quiet K W AY1 AX T|reasons R IY1 Z AX N Z|refactor R IY F AE1 K T ER
review R IH V Y UW1|right R AY1 T|round R AW1 N D|router R UW1 T ER|run R AH1 N|said S EH1 D|same S EY1 M|saw S AO1|say S EY1
season S IY1 Z AX N|sec S EH1 K|shh SH SH SH|shield SH IY1 L D|ship SH IH1 P|short SH AO1 R T|shot SH AA1 T|should SH UH1 D
show SH OW1|skip S K IH1 P|slow S L OW1|snacks S N AE1 K S|so S OW1|someone's S AH1 M W AH N Z|something S AH1 M TH IH NG
sorry S AA1 R IY|spreadsheet S P R EH1 D SH IY T|stay S T EY1|steps S T EH1 P S|still S T IH1 L|story S T AO1 R IY
studies S T AH1 D IY Z|take T EY1 K|tea T IY1|team T IY1 M|technically T EH1 K N IH K L IY|thanks TH AE1 NG K S|that DH AE1 T
that's DH AE1 T S|the DH AX|them DH EH M|theory TH IH1 R IY|there DH EH1 R|they DH EY1|they're DH EH1 R|thing TH IH1 NG
think TH IH1 NG K|this DH IH1 S|three TH R IY1|through TH R UW1|tickled T IH1 K AX L D|to T AX|too T UW1|trap T R AE1 P
trust T R AH1 S T|try T R AY1|two T UW1|um AH1 M|up AH1 P|us AH1 S|wait W EY1 T|waiting W EY1 T IH NG|wall W AO1 L|was W AX Z
way W EY1|we W IY|weird W IH1 R D|were W ER|what W AH1 T|who HH UW1|why W AY1|win W IH1 N|won W AH1 N|works W ER1 K S
would W UH D|wrong R AO1 NG|yes Y EH1 S|yet Y EH1 T|you Y UW1|you're Y UH1 R|your Y AO R
ah AA1|cloud K L AW1 D|nine N AY1 N|mm M M`

export const WORDS: ReadonlyMap<string, readonly string[]> = new Map(
  SPELLED.trim().split(/[|\n]/).map((entry) => {
    const [word, ...sounds] = entry.trim().split(' ')
    return [word as string, sounds]
  }),
)

export const wordsOf = (text: string): string[] => text.toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).filter(Boolean)
