// Layer: delay, rise, fade (ms), material, frequency (Hz), weight, end pitch ratio.
window.cues = []
;(() => {
  let group = 'Cards'
  function cue(id,name,note,level,period,...variants) {
    window.cues.push({id,group,name,note,level,period,
      labels:variants.map(([label])=>label),
      scores:variants.map(([, ...strokes])=>strokes)})
  }
  cue('pick','Select or pick up','Lift a single card from the hand',.62,0,
    ['Paper tip',[0,59,85,'paper',855],[22,56,67,'paper',1080,.39]],
    ['Cork lift',[0,57,113,'cork',424],[16,62,87,'felt',395,.28]],
    ['Silk accent',[0,63,111,'silk',352,1,1.075]])
  cue('move','Place or move','Slide a card into position on the board',.69,0,
    ['Felt tuck',[0,78,138,'felt',423],[81,61,104,'paper',554,.57]],
    ['Padded stop',[0,72,141,'cork',263],[45,68,139,'wood',185,.49]],
    ['Soft descent',[0,83,162,'key',284,.82,.88],[18,94,131,'felt',353,.51]])
  cue('draw','Draw a card','Separate the top card and pull it free',.79,0,
    ['Deck separation',[0,61,81,'paper',582],[103,114,184,'paper',910,.9],[167,88,155,'felt',349,.56]],
    ['Linen pull',[0,66,121,'cork',303],[111,77,109,'paper',745,.72],[177,105,172,'paper',961,.46]],
    ['Lift and tuck',[0,62,118,'key',247,.68],[115,99,202,'silk',315,.77,1.055],[102,110,151,'paper',811,.42]])
  cue('single','Play one card','Commit a single card to a set',.87,0,
    ['Paper seal',[0,62,112,'paper',733],[31,71,214,'wood',221,.71],[64,83,126,'felt',311,.32]],
    ['Walnut finish',[0,71,254,'wood',196],[17,92,229,'key',294,.43]],
    ['Warm imprint',[0,84,260,'key',330],[19,103,223,'silk',165,.73],[0,66,103,'cork',359,.41]])
  cue('trio','Play three cards','Lay down a complete set',.91,0,
    ['Three leaves',[0,57,109,'paper',718,.76],[103,60,127,'paper',825,.86],[213,63,170,'paper',674],[234,73,234,'wood',218,.72]],
    ['Stack in place',[0,65,114,'cork',343,.69],[122,64,122,'cork',295,.78],[252,76,224,'wood',196],[258,93,239,'key',294,.39]],
    ['Folded harmony',[0,70,233,'key',220,.76],[113,76,249,'key',277,.76],[223,85,331,'key',330],[231,108,292,'silk',165,.42]])
  cue('invalid','Invalid move','A quiet cue for a rejected play',.48,0,
    ['Fold back',[0,62,118,'paper',672,.66],[96,76,154,'felt',237]],
    ['Muted pair',[0,65,108,'cork',237],[122,63,132,'cork',217,.67]],
    ['Gentle dip',[0,85,217,'reed',208,1,.82],[22,71,113,'felt',264,.4]])
  group='Turns & timers'
  cue('turn','Your turn','The table passes to you',.92,0,
    ['Open fifth',[0,107,381,'key',196,.84],[171,121,411,'key',294],[197,154,331,'felt',380,.19]],
    ['Velvet call',[0,163,502,'reed',220],[73,170,447,'silk',330,.6],[0,85,185,'cork',294,.28]],
    ['Quiet invitation',[0,81,172,'wood',247,.61],[168,150,414,'silk',370,.78],[165,123,386,'silk',185,.55]])
  cue('low','Under five seconds','One reminder per second below 5s',.76,1000,
    ['Tailor’s mark',[0,64,124,'paper',722],[36,65,113,'felt',394,.49]],
    ['Cork clock',[0,71,146,'cork',338],[12,68,130,'wood',225,.36]],
    ['Muted key',[0,85,181,'key',277],[0,81,154,'felt',319,.49]])
  cue('grace','Grace overtime','A slower pulse while play continues',.66,2000,
    ['Double cushion',[0,94,188,'felt',267],[263,100,215,'cork',212,.76]],
    ['Pendulum pair',[0,88,213,'wood',185,.86],[356,87,216,'wood',164,.6]],
    ['Soft interval',[0,120,283,'silk',196],[339,123,315,'reed',147,.68]])
  cue('extend','Reset timer','Use a time extension',.83,0,
    ['Unfold time',[0,68,131,'paper',503],[75,72,159,'paper',761,.71],[147,141,333,'key',262,.72]],
    ['Clock unwinds',[0,71,132,'cork',321,.63],[137,66,119,'wood',275,.57],[237,62,128,'wood',245,.55],[310,88,260,'key',330,.69]],
    ['Smooth renewal',[0,143,357,'silk',196,.79,1.125],[152,126,318,'reed',294,.65],[238,148,328,'silk',392,.36]])
  group='Game moments'
  cue('finish','Player finishes','A player lays down their last card',.94,0,
    ['Last card',[0,72,161,'paper',760,.63],[95,110,428,'wood',219,.83],[166,125,472,'key',330,.66],[192,144,399,'key',415,.34]],
    ['Amber glow',[0,148,623,'key',247,.89],[43,162,551,'key',311,.63],[98,137,532,'silk',370,.47]],
    ['Rising ribbon',[0,104,320,'reed',220,.69],[219,129,453,'silk',370,.78],[228,164,446,'silk',277,.51]])
  cue('end','Game over','Final standings and podium appear',1,0,
    ['Closing folio',[0,126,260,'paper',640,.54],[133,140,342,'felt',277,.64],[285,130,483,'wood',196,.8],[374,184,652,'key',147,.81],[400,192,543,'key',220,.45]],
    ['Evening cadence',[0,164,513,'key',262,.6],[0,172,532,'key',330,.58],[356,170,727,'key',196,.87],[381,193,678,'key',247,.53],[396,212,650,'silk',294,.35]],
    ['Velvet close',[0,221,783,'reed',196,.66],[108,271,779,'silk',294,.52],[372,254,832,'silk',147,.9],[445,231,686,'silk',220,.36]])
})()
