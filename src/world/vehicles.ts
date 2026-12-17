import {Form, PI, TAU, graphite, ink, white, chrome, gold, red, blue, mint, type Tint} from './art'

const glass=0x235478, reflection=0x91ceeb, rubber=0x171e2b, yellow=0xf89920

export function wheel(m:Form,x:number,y:number,z:number,r=.3,depth=.217,hubs:Tint=chrome) {
  m.cyl(x,y,z,r,depth,rubber,undefined,16,0,PI/2)
  m.cyl(x,y,z,r*.635,depth+.025,hubs,undefined,12,0,PI/2)
  m.cyl(x,y,z,r*.257,depth+.064,graphite,undefined,8,0,PI/2)
  for(const s of [-1,1]) {
    const end=z+s*(depth+.032)/2
    for(let i=0;i<5;i++){
      const a=i*TAU/5
      m.box(x+Math.sin(a)*r*.465,y+Math.cos(a)*r*.465,end,r*.142,r*.218,.01,graphite,0,0,-a)
    }
  }
}

function motorcycle(m:Form,quad:boolean) {
  for(const x of [-.78,.78]){
    if(quad)for(const d of [-1,1]) wheel(m,x,.336,d*.522,.335,.319,red)
    else wheel(m,x,.309,0,.309,.165)
    m.rod([x,.312,0],[x-.2,.691,0],.047,chrome)
    m.rod([x,.312,0],[x*.21,.289,0],.059,graphite)
    if(quad)m.box(x,.716,0,.73,.11,1.411,red)
  }
  m.box(0,.485,0,1.077,.412,quad?.83:.476,graphite)
  m.box(-.289,.752,0,.899,.15,quad?.812:.406,ink)
  for(let i=-1;i<=1;i++)m.box(0,.405+i*.067,0,.38,.032,quad?.896:.5,chrome)
  m.box(-.821,.705,0,.575,.136,quad?.811:.325,red,0,0,-.133)
  m.ball(.312,.759,0,.801,.446,quad?.855:.454,red)
  m.rod([.727,.352,0],[.467,1.042,0],.067,chrome)
  m.rod([.465,1.042,-.438],[.465,1.042,.438],.037,graphite)
  m.cyl(.695,.845,0,.169,.186,chrome,undefined,12,PI/2)
  m.cyl(.794,.845,0,.136,.019,0xfff0a2,undefined,12,PI/2)
  m.box(-1.056,.699,0,.067,.137,.279,0xfc7250)
  for(const i of [-1,1])m.rod([-.904,.329,i*.277],[.012,.308,i*.234],.07,chrome)
}

const paint=[mint,0x4583e2,red,0xe29d3f,white,0x44a581,red,0xffbd3d,0x499858]
export function car(m:Form,id:number) {
  if(id===20||id===21){motorcycle(m,id===21);return}
  if(id===30){tractor(m);return}
  const sport=id===24,bus=id===29,truck=id===28,van=id===26,ute=id===27
  const bodyColor=paint[id-22]??red
  const length=bus?7.45:truck?6.24:id===22?3.204:ute?4.796:4.091
  const h=bus||truck?.447:id===25||ute?.365:.294
  const side=bus||truck?1.06:.84
  const front=length*.5
  const hood=bus||truck?1.273:van?1.149:sport?.683:.89
  m.cushion(0,h+.191,0,length,.342,side*1.989,bodyColor)
  m.box(0,(hood+.448)*.5,0,length-.046,hood-.448,side*1.978,bodyColor)
  m.box(0,h*.781,0,length-.22,.157,side*1.77,graphite)
  m.box(front+.029,h+.132,0,.145,.111,side*2,chrome)
  m.box(-front-.021,h+.132,0,.145,.111,side*2,graphite)
  m.box(front+.044,h+.285,0,.038,.171,.621,ink)
  for(const dir of [-1,1]){
    const z=dir*(side-.052)
    m.box(front-.002,hood-.106,dir*side*.702,.092,.146,.338,0xfff0b2)
    m.box(-front-.004,hood-.126,dir*side*.747,.095,.189,.283,0xdc3438)
    for(const x of [front*.672,-front*.622])wheel(m,x,h,z,h,.188)
    if(truck)wheel(m,-front*.298,h,z,h,.188)
    m.box(.085,.415,z,.78*length,.074,.15,graphite)
  }
  if(bus) {
    m.box(0,1.643,0,length-.043,.885,side*1.941,bodyColor)
    m.box(0,2.104,0,length,.142,side*2,white)
    m.box(-.575,2.24,0,1.521,.225,1.034,chrome)
    for(const i of [-1,1]){
      const z=side*i
      m.box(i*(front-.019),1.649,0,.092,.773,side*1.728,glass)
      m.box(i*front,2.012,0,.09,.136,.737,ink)
      for(let k=0;k<4;k++)m.box(i*(front+.049),2.01,-.21+k*.11,.013,.043,.061,0xffcb78)
      for(let j=0;j<8;j++){
        const x=-front+.527+j*.913
        if(i===1&&(j===2||j===6)){
          for(const d of [-1,1]) {
            m.box(x+d*.199,1.174,z,.392,1.648,.08,graphite)
            m.box(x+d*.199,1.586,z+.036,.299,.729,.024,glass)
            m.box(x+d*.041,1.139,z+.05,.041,.219,.042,chrome)
          }
        } else {
          m.box(x,1.657,z,.841,.759,.044,glass)
          m.box(x,1.819,z+i*.027,.821,.037,.016,reflection)
        }
      }
      m.box(0,.964,z,7.344,.1,.036,white)
    }
    return
  }
  const frontCab=truck?front-.13:van?front-.513:front*.532
  const rearCab=truck?front-.993:van||id===25?-front+.209:ute?.121:-front*.567
  const roof=truck?2.151:van?1.98:id===25?1.773:sport?1.128:1.482
  const cab=(frontCab+rearCab)*.5, cabWidth=frontCab-rearCab
  const mid=(hood+roof)*.5
  // The compact hatch, sedan, coupe, SUV and pickup need different silhouettes
  // even when an athlete is viewed straight from the side in a co-op lift.
  const windshield=truck?.099:van?.301:sport?.591:ute?.311:id===25?.338:id===22?.333:.489
  const rear=truck||van?0:ute?.089:sport?.467:id===25?.147:id===22?.158:.439
  const cap=cab+(rear-windshield)*.5
  const height=roof-hood
  m.slope(cab,mid,0,cabWidth,height,side*1.816,bodyColor,rear,windshield)
  m.cushion(cap,roof,0,cabWidth-rear-windshield+.108,.102,side*1.846,bodyColor)
  const frontAngle=Math.atan2(windshield,height)
  const backAngle=-Math.atan2(rear,height)
  m.box(frontCab-windshield*.5+.019,mid,0,.057,Math.hypot(height,windshield)-.093,side*1.684,glass,0,0,frontAngle)
  m.box(rearCab+rear*.5-.014,mid,0,.044,Math.hypot(height,rear)-.099,side*1.534,glass,0,0,backAngle)
  m.box(frontCab-windshield*.5+.043,mid,side*.457,.036,Math.hypot(height,windshield)-.114,.049,reflection,0,0,frontAngle)
  for(const d of [-1,1]){
    m.box(front+.066,h+.262+d*.06,0,.028,.022,.562,chrome)
    m.box(-front-.042,h+.262,d*.643,.051,.041,.217,0xff9631)
    if(id===25) {
      m.box(cap,roof+.119,d*.632,cabWidth-rear-windshield-.098,.056,.073,graphite)
      for(const x of [rearCab+.394,frontCab-.586])m.box(x,roof+.068,d*.632,.121,.137,.076,chrome)
    }
  }
  m.box(-front-.044,h+.274,0,.031,.13,.429,white)
  if(truck) {
    m.box(-.565,1.493,0,length-1.19,1.815,side*2.013,white)
    for(let j=0;j<12;j++)m.box(-front+.095+j*.429,1.49,0,.045,1.776,side*2.04,chrome)
    m.box(-.559,1.33,0,3.717,.345,side*2.083,blue)
    m.box(-.487,1.61,0,2.821,.106,side*2.083,red)
  }
  if(ute) {
    m.box(-front*.444,hood-.01,0,front-.247,.042,side*1.659,graphite)
    for(const i of [-1,1])m.box(-front*.453,hood+.051,i*side*.871,front-.15,.166,.146,bodyColor)
  }
  if(sport) {
    for(const i of [-1,1])m.box(-front*.905,hood+.107,i*.566,.1,.207,.063,graphite)
    m.box(-front*.91,hood+.212,0,.285,.063,side*2.062,graphite)
    m.box(front*.738,hood+.01,0,.92,.047,.294,white)
  }
  const count=truck||ute||sport?1:van?3:2
  for(const i of [-1,1]){
    for(let j=0;j<count;j++){
      const x=rearCab+cabWidth*(.5+j)/count
      if(van&&j<2)continue
      const left=j===0?rear:0,right=j===count-1?windshield:0
      const w=cabWidth/count-.092
      m.slope(x,mid,i*side*.915,w,height-.115,.039,glass,left,right)
      const glint=w-(left+right)*.812-.068
      if(glint>.05)m.box(x+(left-right)*.406,mid+(height-.115)*.282,i*(side*.915+.023),glint,.031,.011,reflection)
      m.box(x-.127,hood-.089,i*side,.184,.044,.024,chrome)
    }
    m.cushion(frontCab-.139,hood+.068,i*(side+.056),.188,.113,.208,bodyColor)
    m.box(frontCab-.24,hood+.069,i*(side+.081),.021,.067,.141,glass)
    // Door shut lines, a warm indicator, black window moulding and rocker trim.
    // These have no physics or motion components: they scale with the cargo.
    const z=i*(side+.007)
    for(let j=1;j<count;j++){
      const xx=rearCab+cabWidth*j/count
      m.box(xx,(hood+.46)/2,z,.019,Math.max(.15,hood-.46),.018,0x384950)
    }
    m.box(cab,hood-.061,i*(side-.006),cabWidth*.94,.027,.039,0x43545a)
    m.box(front*.627,hood-.19,z,.142,.046,.026,0xe69d55)
    if(van){
      m.box(rearCab+.59,hood+.23,i*(side*.923),.89,.062,.025,0x437281)
      m.box(rearCab+.58,hood+.111,i*(side*.923),.68,.041,.025,0x986955)
    }
  }
}

function tractor(m:Form) {
  for(const i of [-1,1]){
    wheel(m,-.811,.672,i*.742,.672,.392,gold)
    wheel(m,.989,.423,i*.631,.423,.271,gold)
    m.box(-.778,1.416,i*.726,1.258,.112,.512,0x41945f)
    m.box(-.428,1.75,i*.514,1.084,.716,.036,glass)
  }
  m.box(0,.768,0,2.884,.546,1.008,0x366954)
  m.box(.842,1.167,0,1.461,.57,1.06,0x4ca467)
  m.box(-.427,1.696,0,1.236,1.052,1.011,0x41945f)
  m.box(-.426,2.277,0,1.462,.185,1.312,white)
  m.box(.199,1.745,0,.031,.739,.918,glass)
  for(const d of [-1,1]){
    m.box(-.44,1.48,d*.54,.952,.036,.027,graphite)
    m.box(-.08,1.32,d*.54,.079,.047,.034,chrome)
    m.box(.98,1.45,d*.545,.522,.04,.025,0xf1d17f)
    for(let j=0;j<4;j++)m.box(.56+j*.13,1.21,d*.541,.049,.153,.028,0x2d594d)
  }
  m.cyl(.783,1.815,.386,.075,.78,graphite)
  for(let i=0;i<5;i++)m.box(1.578,1.008+i*.079,0,.045,.04,.822,ink)
}

export function cargo(m:Form,c:Tint=red) {
  m.box(0,1.105,0,5.193,2.191,2.224,c)
  for(let i=0;i<15;i++)m.box(-2.436+i*.348,1.105,0,.159,2.201,2.31,c)
  for(const y of [.113,2.134])m.box(0,y,0,5.31,.154,2.376,graphite)
  for(const i of [-1,1]) {
    for(const d of [-1,1])m.box(i*2.606,1.123,d*.583,.081,1.858,1.01,c)
    for(const z of [-.841,-.303,.303,.841])m.cyl(i*2.664,1.106,z,.033,1.848,chrome,undefined,6)
    m.box(1.324,1.598,i*1.161,1.395,.607,.031,white)
    m.box(1.112,1.758,i*1.186,.782,.116,.016,c)
    m.box(1.113,1.514,i*1.186,.548,.141,.016,ink)
  }
}

function tread(m:Form) {
  for(const d of [-1,1]) {
    m.box(0,.376,d*.875,2.932,.718,.587,rubber)
    for(let i=0;i<4;i++)wheel(m,-1.34+.89*i,.381,d*.88,.379,.62,yellow)
    for(let i=0;i<11;i++)m.box(-1.404+.282*i,.38,d*.878,.163,.779,.581,graphite)
  }
}

export function industrial(m:Form,id:number) {
  if(id===33)return cargo(m)
  if(id===34||id===35) {
    for(const d of [-1,1]){
      for(const x of [-2.812,-2.047,2.047,2.812])wheel(m,x,.328,d*.798,.328,.292,graphite)
      m.box(d*3.712,.619,0,.411,.209,.437,graphite)
    }
    m.box(0,.751,0,7.4,.448,2.29,ink)
    if(id===34){
      m.box(0,1.173,0,7.338,.452,2.326,0x386553)
      for(const d of [-1,1]){
        m.box(0,1.741,d*1.094,7.394,1.56,.199,0x568260)
        m.box(d*3.564,1.742,0,.225,1.56,2.299,0x568260)
        for(let i=0;i<=10;i++)m.box(-3.576+i*.715,1.742,d*1.194,.101,1.547,.125,0x314d43)
      }
      for(let i=0;i<9;i++)m.ball(-2.798+i*.723,1.945,i%2?.372:-.311,1.562,1.441,1.279,graphite,0)
    } else {
      m.box(0,1.619,0,7.369,1.336,2.219,red)
      m.box(0,1.653,0,7.404,.26,2.241,white)
      for(const d of [-1,1]){
        m.box(d*2.664,2.419,0,1.908,1.062,2.213,red)
        m.box(d*3.641,2.435,0,.076,.737,1.981,glass)
        m.box(d*2.664,3.032,0,2.037,.181,2.417,graphite)
        for(const z of [-1.12,1.12])m.box(d*2.658,2.438,z,1.606,.731,.036,glass)
      }
      for(let i=0;i<9;i++)m.box(-1.428+i*.357,1.912,0,.19,.648,2.276,graphite)
    }
    return
  }
  tread(m)
  m.cyl(0,.808,0,.84,.254,chrome)
  m.box(-.099,1.123,0,2.847,.584,1.859,yellow)
  m.box(-.238,1.917,.371,1.245,1.092,.969,glass)
  m.box(-.244,2.478,.365,1.437,.144,1.186,yellow)
  for(const x of [-.84,.377])for(const z of [-.13,.862])m.box(x,1.844,z,.116,1.245,.086,yellow)
  if(id===31){
    m.rod([.53,1.15,-.502],[1.628,3.683,-.502],.273,yellow)
    m.rod([1.62,3.68,-.502],[3.376,1.539,-.502],.19,yellow)
    m.rod([.997,1.179,-.502],[1.814,3.243,-.502],.086,chrome)
    m.cyl(1.623,3.653,-.507,.266,.505,graphite,undefined,12,0,PI/2)
    m.box(3.307,1.242,-.502,.442,.982,1.011,graphite,0,0,-.662)
    m.box(3.192,.883,-.502,.878,.162,1.011,graphite)
  } else {
    m.box(2.237,.659,0,.264,1.245,3.061,yellow,0,0,.181)
    m.box(2.369,.122,0,.383,.186,3.059,chrome)
    for(const i of [-1,1]) {
      m.rod([.167,.38,i*1.24],[2.102,.484,i*1.24],.146,yellow)
      m.rod([.539,1.173,i*.876],[2.102,.732,i*1.011],.092,chrome)
    }
  }
}

/** Aircraft point +X; the wings span Z. */
export function aircraft(m:Form,id:number) {
  const prop=id===38, freighter=id===40
  const c=prop?red:freighter?0x465b70:blue
  const body=freighter?0xa9bbc0:white
  const height=freighter?1.223:.963
  m.cyl(0,height,0,.516,5.878,body,.516,16,PI/2)
  m.ball(2.847,height,0,1.776,1.027,1.023,body,2)
  m.cyl(-3.308,height+.129,0,.513,1.828,body,.142,16,PI/2,-.01)
  m.box(-3.312,height+.721,0,.752,1.746,.11,c,0,0,.386)
  m.box(-3.483,height+.529,0,.747,.112,2.72,c)
  for(const s of [-1,1]){
    m.box(3.166,height+.206,s*.226,.394,.22,.453,glass,.17*s,.187*s,-.202)
    m.box(-.117,height-.148,s*.509,5.621,.09,.036,c)
    for(let i=0;i<(prop?3:freighter?5:13);i++)m.box(2.361-i*(prop?.608:.403),height+.127,s*.505,prop?.481:.19,prop?.331:.171,.04,glass)
    const wingY=height+(freighter?.283:-.157)
    m.box(-.282,wingY,s*2.069,1.173,.161,3.961,body,prop?0:-.337*s,-.051*s)
    m.box(prop?-.282:-.917,wingY+.248,s*3.839,1.11,.41,.097,c,prop?0:-.337*s,0)
    if(!prop)for(const dz of freighter?[1.333,2.647]:[1.792]){
      m.cyl(.301,wingY-.319,s*dz,.294,1.218,c,undefined,14,PI/2)
      m.cyl(.936,wingY-.319,s*dz,.221,.067,ink,undefined,12,PI/2)
      m.cyl(.981,wingY-.319,s*dz,.078,.079,chrome,undefined,12,PI/2)
    }
    m.rod([-.415,wingY,s*.674],[-.332,.138,s*.696],.049,graphite)
    wheel(m,-.332,.144,s*.696,.144,.146)
  }
  m.rod([2.382,height-.297,0],[2.382,.131,0],.044,chrome)
  wheel(m,2.38,.132,0,.131,.126)
  if(prop){
    m.cyl(3.721,height,0,.156,.321,c,undefined,12,PI/2)
    m.box(3.753,height,0,.073,1.594,.154,graphite,0,.459)
  }
}

export function ship(m:Form,id:number) {
  const liner=id===41
  m.box(0,.377,0,6.415,.652,2.258,liner?ink:blue)
  m.box(0,.159,0,6.209,.271,2.188,red)
  m.box(.042,.767,0,6.728,.134,2.324,white)
  for(const d of [-1,1]){
    m.box(3.382,.551,d*.583,1.287,.531,1.407,liner?ink:blue,d*.536,0,.117)
    m.box(.16,.562,d*1.129,5.773,.102,.018,liner?gold:white)
  }
  for(let j=0;j<(liner?4:id===36?1:2);j++){
    const len=liner?5.991-j*.527:id===36?2.403:4.46-j*1.533
    const y=1.006+j*.414
    m.box(-.277,y,0,len,.447,1.949,white)
    for(const d of [-1,1]){
      if(!liner)m.box(-.277,y,d*.981,len*.838,.222,.036,glass)
      else for(let i=0;i<Math.floor(len/.357)-1;i++)m.box(-len*.5+.052+i*.357,y,d*.98,.273,.17,.036,glass)
      m.box(-.277,y-.186,d*1.047,len,.056,.091,chrome)
    }
  }
  if(liner)for(const x of [-1.537,-.202]) {
    m.cyl(x,2.698,0,.367,.783,red).cyl(x,3.112,0,.385,.162,graphite)
    for(const d of [-1,1])m.ball(x,1.456,d*1.171,1.097,.309,.323,yellow)
  } else {
    m.rod([-.532,.914,0],[-.532,2.493,0],.044,graphite)
    m.box(-.733,2.33,0,.424,.234,.064,red)
  }
}
