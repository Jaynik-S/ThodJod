// Stroke: material, start (ms), duration (ms), relative pressure, optional size factor.
window.cues = []
;(() => {
  let group = 'Cards'
  function cue(id,name,note,level,period,...variants) {
    window.cues.push({id,group,name,note,level,period,
      labels:variants.map(([label])=>label),
      scores:variants.map(([, ...strokes])=>strokes)})
  }
  cue('pick','Select or pick up','Lift a single card from the hand',.62,0,
    ['Paper peel',['lift',0,132,1],['edge',82,42,.43]],
    ['Thumb brush',['felt',0,92,.8],['paper',38,98,.6,1.15]],
    ['Corner lift',['cork',0,58,.55],['lift',14,105,.88,.81],['edge',63,34,.37,.8]])
  cue('move','Place or move','Slide a card into position on the board',.69,0,
    ['Felt glide',['felt',0,215,1],['edge',144,60,.36,.76]],
    ['Flat landing',['paper',0,77,.45],['pad',53,137,1],['edge',58,66,.57]],
    ['Slow tuck',['paper',0,165,.73,.81],['paper',82,103,.44],['cork',159,82,.57]])
  cue('draw','Draw a card','Separate the top card and pull it free',.79,0,
    ['Long paper pull',['edge',0,52,.47],['paper',16,288,.9],['lift',189,146,.48]],
    ['Deck friction',['cork',0,83,.67],['fan',21,179,.75],['paper',135,153,.64,.78],['edge',235,50,.48]],
    ['Soft separation',['felt',0,154,.88],['lift',81,187,.92],['pad',237,112,.56]])
  cue('single','Play one card','Commit a single card to a set',.87,0,
    ['Card on cloth',['lift',0,107,.56],['edge',89,95,.71],['pad',95,172,1]],
    ['Dry paper slap',['paper',0,89,.63],['edge',55,112,1],['edge',70,72,.45,.74],['cork',59,139,.75]],
    ['Padded oak',['felt',0,163,.65],['oak',116,159,.78],['pad',123,173,.85],['paper',122,78,.49]])
  cue('trio','Play three cards','Lay down a complete set',.91,0,
    ['Overlapping leaves',['paper',0,125,.71],['edge',60,83,.65],['paper',64,129,.75,.89],['edge',124,92,.63,.91],['paper',131,130,.76],['pad',208,144,1]],
    ['Quick fan',['fan',0,250,.85],['edge',59,52,.71],['edge',102,56,.8,.87],['edge',138,69,.86,1.06],['cork',142,126,.92]],
    ['Stack settles',['felt',0,171,.7],['pad',93,155,.92],['edge',99,79,.57],['cork',174,101,.74],['oak',241,155,.78],['paper',207,119,.59]])
  cue('invalid','Invalid move','A quiet cue for a rejected play',.48,0,
    ['Cloth catch',['felt',0,103,1,.75],['felt',80,89,.69,.8]],
    ['Damped stop',['paper',0,86,.5,.77],['pad',54,108,1]],
    ['Muted refusal',['cork',0,75,.8,.77],['pad',92,92,.65,.89]])
  group='Turns & timers'
  cue('turn','Your turn','The table passes to you',.92,0,
    ['Broad felt sweep',['room',0,396,.62],['felt',33,307,.83],['lift',106,216,.45],['pad',231,144,.71]],
    ['Knuckle on oak',['oak',0,154,.85],['oak',158,174,.69,.95],['room',143,263,.32]],
    ['Cards drawn close',['fan',0,254,.64,.79],['paper',116,218,.55],['cork',258,128,.82],['pad',263,190,.97]])
  cue('low','Under five seconds','One reminder per second below 5s',.76,1000,
    ['Felt mallet',['pad',0,157,1,1.19],['cork',5,100,.63]],
    ['Paired wood taps',['oak',0,116,.82,1.12],['oak',146,128,.68,1.07]],
    ['Brushed clock',['felt',0,112,.63],['edge',55,72,.44,.71],['cork',58,115,.88,.92]])
  cue('grace','Grace overtime','A slower pulse while play continues',.66,2000,
    ['Deep double pulse',['pad',0,192,1],['pad',255,182,.7,.95],['felt',196,178,.43]],
    ['Quiet pendulum',['oak',0,159,.86,.94],['felt',20,237,.38],['cork',915,131,.53,.74]],
    ['Breath on felt',['room',0,488,.64],['felt',48,357,.71],['cork',241,148,.8,.89]])
  cue('extend','Reset timer','Use a time extension',.83,0,
    ['Released pressure',['pad',0,152,.83],['lift',12,275,.7,.79],['felt',140,305,.73]],
    ['Wooden slide',['oak',0,103,.78],['felt',17,229,.79],['cork',201,131,.76],['room',189,277,.38]],
    ['Fresh page',['edge',0,81,.5],['lift',18,254,.76],['paper',167,244,.72],['pad',307,154,.8]])
  group='Game moments'
  cue('finish','Player finishes','A player lays down their last card',.94,0,
    ['Last card lands',['paper',0,209,.57],['edge',123,123,.76],['pad',131,224,1],['room',140,540,.42]],
    ['Gentle table taps',['oak',0,179,.74],['pad',12,132,.64],['oak',165,173,.9,1.04],['felt',189,373,.49]],
    ['Hand folds away',['fan',0,341,.65],['paper',162,256,.69,.84],['cork',339,136,.81],['pad',363,195,.93]])
  cue('end','Game over','Final standings and podium appear',1,0,
    ['Gather the deck',['fan',0,452,.73],['felt',205,390,.82],['paper',315,249,.54],['edge',533,108,.6],['pad',542,242,1],['room',549,574,.38]],
    ['Quiet applause',['felt',0,611,.42],['cork',26,133,.56],['edge',35,131,.43,.74],['pad',113,182,.73],['cork',202,157,.88,.84],['paper',210,179,.56],['oak',387,172,.72],['room',396,564,.42]],
    ['Table settles',['room',0,912,.56],['lift',37,446,.43,.7],['felt',227,516,.67],['oak',449,196,.81,.9],['pad',458,275,.82],['paper',485,296,.38,.77]])
})()
