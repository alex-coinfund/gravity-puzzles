// Plain JSON-compatible descriptions. See LEVELS.md for units and options.
const levels = [
  {
    title: 'The Slingshot',
    limit: 620,
    bodies: [
      {id:'sol', name:'Sol', skin:'star', mu:100000, size:28},
      {id:'nara', name:'Nara', skin:'rock', mu:4600, size:5.5, orbit:{parent:'sol', radius:100, phase:0}},
      {id:'vela', name:'Vela', skin:'gas', mu:3400, size:15, orbit:{parent:'sol', radius:198, phase:1.753}},
      {id:'lyra', name:'Lyra', skin:'rings', mu:1800, size:12, orbit:{parent:'sol', radius:322, phase:3.333}}
    ],
    player: {
      radius:2, dryMass:25, fuelMass:100, exhaustSpeed:24.91,
      start:{around:'nara', radius:16, phase:3.141592653589793, direction:-1},
      gravity:[{from:'sol'}, {from:'nara'}, {from:'vela'}, {from:'lyra'}]
    },
    mission: {
      assist:{body:'vela', radius:46, work:10},
      target:'lyra', approach:65,
      capture:{radius:51, degrees:90},
      gate:{radius:30, width:5, phase:0.7, direction:-1}
    },
    intro:[
      'Gain speed at Vela, then brake into orbit around Lyra. Use ¼× or pause to plan your approach.',
      'Stay in a closed orbit inside the blue circle for 90°, then meet the violet gate.'
    ],
    hints:[
      'Transfer hint · Try a closest radius near 30. Brake against your motion near Lyra.',
      'Example · Wait 4.9 s, aim 10°, fuel 38%. Brake near T + 28 s at 326°, 36%.'
    ]
  },
  {
    title:'Far Tide',
    limit:620,
    previewSeconds:76,
    framing:[{x:-162,y:-415},{x:360,y:430}],
    bodies:[
      {id:'sol', name:'Sol', skin:'star', mu:100000, size:60},
      {id:'nara', name:'Nara', skin:'rock', mu:0, size:6, orbit:{parent:'sol', radius:100, phase:-2.3558808492471113}},
      {id:'vela', name:'Vela', skin:'gas', mu:350, size:11, orbit:{parent:'sol', radius:162, phase:-0.3892938428632209}},
      {id:'lyra', name:'Lyra', skin:'rings', mu:1800, size:12, orbit:{parent:'sol', radius:450, phase:-3.076578350196588}}
    ],
    player:{
      radius:2, dryMass:510, fuelMass:100, exhaustSpeed:24.91,
      start:{around:'sol', radius:100, phase:-1.9958808492471114},
      gravity:[{from:'sol'}, {from:'vela', range:46, fade:3}, {from:'lyra', range:65, fade:3}]
    },
    mission:{
      assist:{body:'vela', radius:46, work:10, cumulative:true, optional:true},
      target:'lyra', approach:65,
      capture:{radius:51, degrees:90},
      gate:{radius:30, width:5, phase:-0.3471975511965977, direction:-1}
    },
    intro:[
      'Lyra lies beyond fuel range. Coast alongside Nara, then pass behind Vela inside the amber circle.',
      'Vela and Lyra have local gravity fields. Nara is a passive marker. Hold a quarter orbit to open the exit.'
    ],
    hints:[
      'Aim is recoil clockwise from up. The mint path predicts up to 76 seconds on the long transfer.',
      'Start with 70% fuel and 234°. Adjust Wait until the closest Lyra radius is near 26. Save fuel to brake.',
      'Example · Wait 3 s, aim 234°, fuel 70%. Brake at T + 63.5 s with 14° and 20%.'
    ]
  }
]
