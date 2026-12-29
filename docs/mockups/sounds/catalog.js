// Each row maps a game moment to three independently scored audition buttons.
// A leading number is the test interval in milliseconds.
window.cues = []
;(() => {
let group
for (const line of `
# Cards & hand
180 Hover a card|Once per new card under the pointer|Silk whisper:s2100/.55|Fine edge:f3450/.66 k940/.24|Cork tip:w730/.38
Select a card|Lift one card in hand|Paper curl:r1600 f3100@55|Ivory snap:k930 w560@14/.65|Maple pluck:p440/.77
Deselect a card|Lower one picked card|Soft return:s2350 t230@57/.45|Edge down:k780 k540@28|Muted walnut:w340 m220/.42
Three cards selected|A trio is ready for inspection|Tips together:f2300 f2700@32 f3300@62|Triple notch:k600 k750@39 k900@78|Bright pair:p392 p587@70
Clear selection|Cancel several picks or clear stacks|Folding fan:a2750|Tidy knocks:w490 k660@36 t185@75|Falling felt:m440 m330@77/.8
Pick up|Start dragging a single card|Linen lift:r1150|Corner peel:f4100 r2100@12 k800/.55|Thumb pop:t285 r980@8
280 Drag across felt|Preview short strokes during movement|Velvet grain:h1480|Paper tooth:s3200/.8 s2700@86/.55|Brushed wood:h840 w390@72/.32
Reorder hand|Drop between two hand cards|Slide home:s2700 f2500@110|Slot click:k710 f3700@22 k890@58|Padded tuck:r1350 w390@76
Cancel drag|Return to the starting position|Reverse sweep:r1650 s2700@90|Elastic tip:k840 k560@63 k440@99/.55|Soft bounce:t210 t248@85/.45
Sort by rank|Regroup matching values|Paper cascade:a3700 s2450@160|Stepped edges:k520 k650@48 k780@96 k1040@144|Ascending oak:w330 w415@70 w494@140
Sort by suit|Gather cards into suits|Four folds:s2400 s2900@55 s3200@110 s2100@165|Twin packets:f3800 k740@30 f3100@119 k630@145|Rounded fan:p330 p494@50 p415@106 m330@165
Draw one|Pull from the pile into your hand|Long peel:r1800 s3400@104 f2850@204|Deck snap:k850 f4000@8 s2900@52 k610@181|Cushioned draw:w310 r1570@45 t190@176
# Board
Pick a stack|Select a stack or its trailing cards|Layered lift:r1200 r1960@40|Two corners:k620 k835@31 f2400@41|Oak grip:w270 w405@45
Place a card|Drop one board card on open felt|Felt landing:h1500/.8 f2400@34|Clean slap:f3850 t235 k720@8/.6|Flat cedar:w365 t164/.72
Slide a stack|Reposition a whole set|Heavy glide:h1250 s2300@42 t165@168|Stack scuff:a2600 k550@169|Wooden sled:w255 h1120@15 w310@186
Insert into stack|Slot a board card between neighbors|Paper seam:s3150 f3800@89|Little latch:k680 k1020@50|Tucked edge:w370 r1300@8 w490@102
Prepend or append|Attach at either end of a stack|Edge kiss:f2550 s1800@12|Square ends:k770 k775@42|Magnetic fit:t240 w480@37
Split off|Detach the tail as a new stack|Peeling layers:r2150 s2700@122|Two halves:k900 f3300@18 k570@99|Forked knock:w420 w280@114
Multi-select stacks|Release a selection rectangle|Wide sweep:r1050 r1450@36 r1880@72|Linked ticks:k565 k705@40 k845@80|Warm cluster:m294 p440@60
Move several stacks|Set the group down together|Broad shuffle:a2350 h1450@32 f2550@215|Staggered deck:t175 k560@24 k660@50 f3500@73|Solid landing:w245 w325@32 t150@74
Incomplete set|Temporary invalid stack during edits|Fabric snag:h980 f1800@38|Hollow joint:k590 w295@58/.7|Low question:m247 p294@106/.56
Board valid again|Last incomplete set repaired|Paper seal:r1280 f3200@98|Snug fit:w370 k740@47|Clear glass:b494/.74 m370
Undo move|Restore the previous arrangement|Reverse brush:s2850 r1450@64|Back step:k860 k655@53 w330@86|Descending pluck:p494 p370@72
Reset turn|Restore the entire starting board|Gather and settle:a3250 s2200@125 t190@271|Ratchet back:k920 k770@47 k620@94 w310@164|Amber rewind:m494 p392@80 m247@163
Move rejected|Illegal play or refused action|Soft recoil:s1780 t180@50 t164@143/.6|Double cork:w295 w245@102|Gentle fall:m330 m247@118
# Plays
Play one card|Commit one hand card and end turn|Silk and seal:s3250 f4050@95 m392@103/.6|Table snap:f4400 k960@7 t185@13 w410@41|Walnut accent:w294 p440@64
Play a trio|Commit a new three-card set|Fan and settle:f2900 f3450@58 f4050@116 t195@130|Three crisp cuts:k640 f2700 k805@63 f3200@63 k960@126 t220@128|Marimba bloom:m330 m415@74 m494@148
Opponent plays one|A single card across the table|Distant slide:s2050 t168@98/.58|Far edge:f2900 w315@22/.72|Soft acorn:p294/.72 w220/.48
Opponent plays a trio|A new set across the table|Distant flutter:a2500 t175@160/.65|Across the grain:k490 k610@54 k735@108|Low trio:w247 w311@68 m370@136/.68
Opponent rearranges|One remote board edit or group move|Faint rub:h1650/.75|Far shuffle:f2460/.78 k520@38/.48|Low oak:w265/.6 t145@12/.34
Opponent draws|Pile count drops across the table|Soft pull:r1250 s2050@63/.7|Deck lip:k585 f2500@32|Quiet tuck:w285 h1370@17
Draw restores board|A draw also rolls back invalid edits|Reverse fan:a2480 r1550@133 s2980@234|Reset and pull:k770 k580@65 w280@106 f3400@178|Falling leaf:p415 m311@92 s2800@177
# Turns & timers
Your turn|The hand spotlight starts|Soft invitation:m330 b494@105|Desk call:w392 w587@95 p587@105|Sunny lift:p294 m440@80 b587@182
Hand spotlight wave|Optional accent for the rising hand|Silk wave:r1400 r1900@85 r2350@175|Ripple deal:a3200 f4200@249|Bamboo ripple:w330/.6 w392@55/.6 w494@110/.6 w587@165/.6
Another player's turn|Pass attention across the table|Felt pass:h1550 m247@60/.56|One baton:w350 k525@40/.52|Quiet handoff:p330/.68 m247@90/.58
1000 Normal timer tick|Once per second while timed|Padded pin:t305/.36 f1750/.32|Clock tooth:k850/.52|Small pendulum:w505/.47
Low time begins|Ten seconds remain|Quiet nudge:m370/.75 m440@165/.75|Twin taps:w410 w554@129|Glass glint:b554/.76 p370@82/.55
1000 Under five seconds|Replace normal ticks below five|Paired pulse:t265/.64 t335@148/.58|Quick woodblock:w554/.84 k830@111/.7|Urgent droplets:m494/.75 p659@140/.68
Time expires|The clock crosses zero|Low cushion:t165 m294@50 m220@172|Clock stop:k820 w410@75 w205@160|Dusk bell:b392 m262@158
1000 Grace overtime|Stay audible while play continues|Slow heartbeat:t190/.74 t225@225/.55|Hollow clock:w330 k660@200/.64 w330@400/.48|Suspended glass:m370/.77 b494@235/.61
Host can skip|Skip becomes available to the host|Subtle cue:r1420 m349@103|Latch opens:k510 k840@76 w420@121|Rising pair:p392 b523@134
Reset timer|Spend a time extension|Fresh breath:s1900 r1830@112 b494@198/.66|Wind up:k450 k600@60 k750@106 w500@160|Renewed lift:m262 p392@83 m523@156
Auto-draw|Clock ends the turn automatically|Brush and drop:h1650 s3100@115 t180@224|Clock and deck:k880 w440@66 f3900@138 t210@149|Gentle timeout:m349 m262@128 r1650@155
Host skips turn|Forced draw after grace|Side sweep:s3150 s2150@94 t155@187|Double stop:k720 k720@62 w270@162|Passing baton:p440 w330@115 m220@190
# Lobby
Create room|Your new table opens|Unfold felt:h1650 r1480@129 m330@194|Table legs:t175 w350@98 k700@144|Welcome glow:m294 b440@140
Join room|Take your own seat|Settle in:s2300 t165@132|Chair tuck:w250 k500@85|Warm arrival:p330 m494@114
Player joins|Another seat fills|Soft arrival:r1450 m392@91/.7|Friendly knock:w360 w480@79|Bright hello:p440 b554@115/.65
Player leaves|Seat vacated voluntarily|Fading fabric:h1710 s1400@120|Chair back:w350 w235@95|Quiet departure:p392 m294@128
Copy room code|Successful clipboard copy|Paper stamp:f2800 t240@9|Clip shut:k720 k1080@37|Honey drop:p554 w277@12
Copy invite link|Shareable room link copied|Paper loop:r1850 f3200@96|Linked clicks:k650 k970@45 k810@88|Twin drops:p415 p622@74
Lock room|Close entry to new players|Soft bolt:s1750 t165@93|Brass catch:k910 w305@62|Oak latch:w420 w210@68
Unlock room|Reopen entry|Bolt slides:r1150 f2650@95|Catch lifts:w310 k930@74|Oak release:w247 p494@93
Transfer host|The crown changes seats|Satin lift:r2000 b440@110/.7|Crown clicks:k880 w440@53 k1100@129|Warm handover:m330 p494@92 b659@186/.6
Kick or remove|Host removes a seat|Short sweep:s1980 t152@91|Firm clasp:k610 w245@73|Muted exit:m311 w207@113
Change critter|Pick a seat avatar|Soft paw:t305 f2100@21|Tiny hop:w480 k720@65|Curious pluck:p523 p659@86/.6
Change seat color|Choose a swatch|Brush dab:h2150/.7 t275@26/.6|Paint lid:k810 w405@27|Glass bead:b622/.65
Change hand size|Adjust cards per player|Deck edge:f3270 s2550@16/.57|Dial tooth:k680/.74|Small peg:w455/.75
Timer settings|Change duration or timer mode|Felt switch:s1650 k640@60/.65|Clock detent:k960 w480@32|Rounded dial:p370 w555@40/.6
# Game flow
Game starts|Lobby opens onto the board|Table unfurls:h1850 r1970@114 m392@207|Opening knock:w262 w392@110 t196@211 k785@225|Golden opening:m262 p330@87 m392@181 b523@274
Initial deal|Cards fan into players’ hands|Silky shuffle:a3350 a2850@222 s3100@425|Six quick cuts:f2900 f3400@70 f3800@140 f3100@210 f3600@280 f4200@350 t188@388|Dealer rhythm:w310 a2450@45 w392@186 a3100@223 w490@390
First place|First player empties their hand|Soft laurel:r2200 b523@65 b784@230|Crown knock:w392 p523@85 w659@163 m784@268|Amber sparkle:m330 b494@96 p659@183 b988@322/.75
Second place|Runner-up finishes|Silver ripple:r1870 b494@80 b659@212/.73|Two rosettes:w370 m494@82 w740@190|Bright finish:p294 p440@95 b587@205
Third place|Third player finishes|Bronze glow:h1660 b440@110|Podium step:w330 w440@84 m554@165|Toasted maple:m262 p392@93 m523@215
Later finish|Fourth place onward|Soft ribbon:r1760 m415@105|Quiet salute:w330 w495@108|Gentle glint:p349 b523@116/.66
Enter spectator mode|Finished player can watch hands|Curtain lift:r1100 r1700@86|Seat shift:s1850 w275@128|Open window:m247 b370@110/.66
Pile exhausted|The last draw ranks remaining hands|Last leaf:s3100 f2200@144 h970@185|Empty deck:k610 w305@103 t153@188|Closing pair:p330 b220@152
Host ends game|Host calls an early finish|Folded cloth:h1750 h1100@135 t175@310|Closing gavel:w260 t130@12 w195@162|Low resolution:m392 m294@128 b196@261
Game over|All play stops|Felt settles:a2350 h1190@180 m262@293|Final seal:w392 w294@123 t165@248 m330@262|Warm close:b494 m392@140 b262@312
Final standings|Podium and remaining ranks appear|Quiet shimmer:r1940 b392@85 b494@216 b587@355|Three steps:w262 m392@117 w494@231 m659@361|Sunlit glass:p330 b440@95 m554@204 b880@363/.76
Play again|Return everyone to the lobby|Gather deck:a3400 a2450@183 t180@366|Fresh stack:k740 k550@63 w275@137 r1750@170|New round:m392 p294@111 b440@256
# History & review
Open History|Bring up the turn log|Page lift:r1650 s3200@112|Book clasp:k730 w365@53|Soft bookmark:p349 m440@88
Filter history|Switch between all, plays and draws|Index card:f3350/.82|Tab notch:k765/.73|Quiet bead:w495/.72
Locate played cards|Highlight a past play on the board|Paper glint:r2300 f3750@111|Focus snap:k740 k1110@71|Finder glow:b587 p392@26/.6
Open Miss Review|Browse missed opportunities|Open folio:s2450 r1680@135|Two hinges:w294 k880@65 w392@131|Curious glass:m370 b554@158
Review ready|Analysis returns playable options|Slip delivered:s3100 w440@128|Small stamp:k840 t280@14|Warm answer:p392 b494@125
No misses|Clean review result|Clear air:r1450 b587@99/.68|Polished oak:w392 w587@86|Gentle sparkle:m440 b659@154
Switch player|Review or spectate another hand|Hand sweep:a2950/.85|Seat click:w355 k710@37|Soft shift:p311 p415@64/.75
Browse missed turns|Previous or next draw|Thick page:r1720 s2600@103|Binding tap:f3350 w375@86|Turn marker:m311 p466@76
Browse play options|Compare solutions for a draw|Thin leaf:s3750/.83|Index notch:k755 k950@32/.74|Light pluck:p494/.83
Open turn replay|Load a recorded board sequence|Paper reel:a2700 r1600@136|Reel latch:k630 w315@52 k945@115|Looking back:p494 m330@103
Start replay|Play, resume or replay from start|Soft roll:r1240 f2550@73|Catch release:w315 k630@51|Short lift:p330 p440@66
Pause replay|Hold the current frame|Soft brake:s1920 t210@74|Twin stops:k700 k550@29|Damped key:w370 t185@30/.6
500 Replay step|Advance one recorded move|Page edge:f3100 s1900@12/.58|Single tooth:k685 w340@14/.46|Muted peg:w415/.79
150 Scrub timeline|Sample only when crossing a step|Silk grain:f2260/.62|Tiny detent:k875/.46|Velvet peg:w570/.42
Reset replay|Seek back to the beginning|Reel back:a2800 r2100@120|Backward teeth:k850 k695@45 k540@88|Return pluck:p440 p294@78
Replay speed|Change playback rate|Fabric notch:f2250 r1330@8/.62|Gear change:k515 k775@43|Small turn:w494 p659@55/.47
Replay complete|Last recorded step settles|Paper rest:s2200 t190@117|End cap:w330 k660@38|Quiet cadence:m392 m262@132
# Interface
Button click|Fallback for ordinary actions|Linen tip:f2750/.72|Ivory tap:k825/.72|Small cork:w445/.69
Switch tabs|Create or join and similar tabs|Soft shift:s2450/.72|Slide switch:k585 k780@30/.67|Wooden bead:w396/.85
Open menu|Table menu or host controls|Drawer glide:s1850 w285@120/.6|Latch tap:k670 k890@56|Hollow rise:w294 m392@73/.72
How to play|Open the rules booklet|Turn leaf:r1950 s2450@118|Book spine:w260 f3200@89|Warm pages:p294 m370@99
Open theme picker|Reveal the available table themes|Swatch fan:a3500/.9|Sample chips:k650 k810@42 k970@84|Light prism:p440 b659@86/.66
Apply theme|Change the table palette|Silk wash:h2350 r1660@129|Fresh felt:f3450 s2100@45 w330@156|Color bloom:m349 b523@101 p698@160/.5
Close panel|Dismiss any picker, menu or dialog|Fold shut:s2280 f1950@94|Soft catch:k710 w355@46|Felt close:m330/.75 t165@71/.52
Toggle fullscreen|Enter or exit immersive view|Wide brush:h2100 r1300@82|Frame lock:k570 k855@64|Spacious drop:b392/.78 w262@15
View final board|Peek behind the standings|Curtain slide:h2050 s2680@124|Lift frame:w310 k620@74|Open air:m294 b440@123/.62
Show standings again|Return from the board peek|Curtain falls:s2900 h1280@93|Frame settles:k630 w315@75|Warm return:p440 m294@123
Confirm action prompt|Show a consequential choice|Quiet pause:h1460 m330@74/.63|Hollow double:w315 w375@103|Soft question:p349 b440@144/.62
Error or copy failure|Entry, clipboard or load error|Paper snag:f2100 h1080@20|Muted knock:w275 t183@89|Soft caution:m294 p220@124
Retry|Request the failed load again|Short lift:r1660 k650@84/.5|Reset catch:k640 w320@37 k805@88|Fresh start:p311 p466@90
Connection interrupted|Table reconnect or player offline|Fading brush:s2500 h970@110|Broken pair:w350 w233@173|Falling glass:b370 m247@186
Connection restored|Resume the table or see a player return|Rising brush:h1200 r1750@115 m392@214/.6|Joined pair:w294 w440@111|Clear again:m330 b494@163
`.trim().split(/\r?\n/)) {
  if (line.startsWith('# ')) {
    group = line.slice(2)
    continue
  }
  const [heading,note,...options] = line.split('|')
  const [,interval,name] = /^(?:(\d+) )?(.+)$/.exec(heading)
  const pairs = options.map(item => item.split(':'))
  window.cues.push({
    id: name.toLowerCase().replace(/[^a-z0-9]+/g,'-'),
    group,name,note,period:Number(interval || 0),
    labels:pairs.map(pair => pair[0]), scores:pairs.map(pair => pair[1]),
  })
}
})()
