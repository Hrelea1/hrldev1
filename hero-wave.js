/* ==========================================================================
   HrlDEV — Gallery Hero Halftone Dot-Matrix Animations (Canvas 2D)
   Zero dependencies; supports:
     - "hands" (default, servicii.html): Creation of Adam monochrome black dots
     - "starry-night" (index.html): Van Gogh Starry Night (1889) full-color swirls
     - "walnut-frame" (index.html): Carved old walnut & antique-gilt museum frame
   ========================================================================== */

(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const GRID_W = 104;
  const GRID_H = 38;
  const CYCLE_SECONDS = 11;
  const STARRY_CYCLE_SECONDS = 12;
  const WALNUT_CYCLE_SECONDS = 10;

  // Spotless 104x38 quantized grayscale heightmap extracted from the Creation of Adam fresco
  const HANDS_ROWS = [
    '00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
    '00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
    '00000000036666666654000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
    '00000001476555766677720000000000000000000000000000000000000000000000000000000000000000000000000000001343',
    '00001057522245666666677765555540000000000000000000000000000000000000000000000000000000000000000024566655',
    '00101753132245666666555556777779900000000000000000000000000000000000000000000000000000000002455566555555',
    '01356655432245656666524445567776960000000000000000000000000000000000000000000000000000000134455566555555',
    '01345678777666644456522245545566796210000000000000000000000000000000000000000000000000001114444455555555',
    '00255699988876543345522245555556679850000000000000000000000000000000000000000000000000001114444455555555',
    '23577999999999754111563226555234567899950000000000000000000000000000000000011132100002444345555555555555',
    '66788999999999954211256669877654444566899600000000000000000000000000000321000234200057888788766655555555',
    '66788999999999976311256679896676553455679900000000000000000000000000000222122255200467999988876655555555',
    '66789999999999986653135569979997788643257890000000000000000000000000012532234356556767999999877666666655',
    '66799999999999977755123459989999999976656790000000000000000000123220433432244357778778999999877766666665',
    '67899999999985007776542236899899999999995569000000000011553333122446457534323467999989988888888877888887',
    '78999999999100000677772135797299999999999756800000203026997777112178996223400479999998999999999999999999',
    '88999999996000000377765345589799989999999575950003226779999999015279950045401489999999999999999999999999',
    '99999999900000000001586665557899998999999356890029999998226999866747700067534699999999999999999999999999',
    '99999999900000000000002566556799991799999627791009997520000122777977411278645799999999999999999999999999',
    '99999999000000000000000001366666990099999800886000000000000000039994125999989999999997999999999999999999',
    '99999950000000000000000000008668890009999920000000000000000000088400699999999999999940000135659999999999',
    '99999900000000000000000000001669887009999910000000000000000000042433999999999999999000000000014599999999',
    '99998000000000000000000000000099779106999900000000000000000002042799987799999999996000000000000000000000',
    '99970000000000000000000000000089979007999900000000000000000065264899965699999999970000000000000000000000',
    '99200000000000000000000000000073450000596930000000000000000863546997995589988999700000000000000000000000',
    '50000000000000000000000000000000000000000000000000000000000176699956999997999920000000000000000000000000',
    '00000000000000000000000000000000000000000000000000000000000007999657966899999300000000000000000000000000',
    '00000000000000000000000000000000000000000000000000000000000006699699727799000000000000000000000000000000',
    '00000000000000000000000000000000000000000000000000000000000005799699077996000000000000000000000000000000',
    '00000000000000000000000000000000000000000000000000000000000015998699199980000000000000000000000000000000',
    '00000000000000000000000000000000000000000000000000000000000005896993078960000000000000000000000000000000',
    '00000000000000000000000000000000000000000000000000000000000006697980087770000000000000000000000000000000',
    '00000000000000000000000000000000000000000000000000000000000006796770047650000000000000000000000000000000',
    '00000000000000000000000000000000000000000000000000000000000005697860006700000000000000000000000000000000',
    '00000000000000000000000000000000000000000000000000000000000000587700000000000000000000000000000000000000',
    '00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
    '00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
    '00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
  ];

  // Decode into a flat Float32Array [0..1] once for fast bilinear lookups
  const HANDS_DATA = new Float32Array(GRID_W * GRID_H);
  for (let y = 0; y < GRID_H; y++) {
    const row = HANDS_ROWS[y];
    for (let x = 0; x < GRID_W; x++) {
      HANDS_DATA[y * GRID_W + x] = (row.charCodeAt(x) - 48) / 9;
    }
  }

  const BUCKETS = [
    { min: 0.1, radius: 0.65, fill: 'rgba(0, 0, 0, 0.24)' },
    { min: 0.2, radius: 0.92, fill: 'rgba(0, 0, 0, 0.38)' },
    { min: 0.32, radius: 1.2, fill: 'rgba(0, 0, 0, 0.54)' },
    { min: 0.45, radius: 1.5, fill: 'rgba(0, 0, 0, 0.7)' },
    { min: 0.58, radius: 1.8, fill: 'rgba(0, 0, 0, 0.84)' },
    { min: 0.72, radius: 2.1, fill: 'rgba(0, 0, 0, 0.94)' },
    { min: 0.84, radius: 2.38, fill: '#000000' },
    { min: 0.93, radius: 2.65, fill: '#000000' },
  ];

  // Authentic Vincent van Gogh "The Starry Night" (1889) oil pigment palette
  const STARRY_BUCKETS = [
    { radius: 1.05, fill: '#0D1B3E' }, // 0: deep midnight indigo
    { radius: 1.45, fill: '#172E5C' }, // 1: Prussian blue night sky / hills
    { radius: 1.75, fill: '#234B8E' }, // 2: ultramarine blue
    { radius: 2.05, fill: '#3268B2' }, // 3: cobalt swirl midtone
    { radius: 2.25, fill: '#5E9AD4' }, // 4: cerulean luminous swirl ridge
    { radius: 2.35, fill: '#93C4E8' }, // 5: pale sky-blue crest & aura
    { radius: 2.55, fill: '#0B1618' }, // 6: cypress deep shadow
    { radius: 2.35, fill: '#172C24' }, // 7: cypress midnight pine-olive
    { radius: 1.95, fill: '#294435' }, // 8: cypress bronze-olive highlight
    { radius: 2.15, fill: '#E5A93B' }, // 9: Van Gogh warm ochre / halo / village lights
    { radius: 2.45, fill: '#F4CE52' }, // 10: chrome yellow ring
    { radius: 2.7, fill: '#FFF5B8' },  // 11: starlight cream moon & star cores
    { radius: 3.05, fill: '#FFFDF0' }, // 12: peak starlight sparkle glint
  ];

  // Antique carved old walnut & patinated gilt museum frame pigment buckets (11 finely graded shades)
  const WALNUT_BUCKETS = [
    { radius: 1.75, fill: '#140A05' }, // 0: deep pore / miter crevice / rabbet
    { radius: 1.7, fill: '#1A0E08' },  // 1: espresso walnut latewood ring
    { radius: 1.65, fill: '#2A170D' }, // 2: aged heartwood shadow
    { radius: 1.6, fill: '#3D2314' },  // 3: classic old walnut dark grain
    { radius: 1.55, fill: '#52301B' }, // 4: rich medium walnut body
    { radius: 1.55, fill: '#6B4126' }, // 5: warm burnished walnut mid-light
    { radius: 1.6, fill: '#845334' },  // 6: satin walnut figure ridge
    { radius: 1.65, fill: '#9E6944' }, // 7: aged honey-walnut catchlight
    { radius: 1.7, fill: '#B68256' },  // 8: polished burl highlight
    { radius: 1.75, fill: '#B98D4B' }, // 9: patinated antique bronze/gilt inner slip
    { radius: 1.85, fill: '#DFB86B' }, // 10: warm spotlight gilt beading & corner rosette
  ];

  // Quantized 112x88 palette-index map extracted directly from assets/starry-night.jpg (1280x1014)
  // Encoding: '0'..'b' maps 1-to-1 into STARRY_BUCKETS [0..11]
  const STARRY_IMG_W = 1280;
  const STARRY_IMG_H = 1014;
  const STARRY_MAP_W = 112;
  const STARRY_MAP_H = 88;
  const STARRY_MAP_ROWS = [
    '008111113343331216111112221111111222233332222222222322232233222111111111212221121122222222333333322233223223112a',
    '001111123343334420011112343211112222244333222222222323433222222122111111123211220232232122222222233233323222222a',
    '1111112333999944320011123993100012233343334311112122232232121221222122222322222213222223232222212222232222222339',
    '1111112344999943421111133994211012224399333222223221222332222222222222221223223223222232222332223334444433332229',
    '111111234499994332112012344321111124339933224993322222231222222232332333222222222321122322233333444443444443333a',
    '11111123434999444211111111101221112334332432499932222211121221123449443232222212322123322122234454aa94434444233a',
    '110111133444443432222871111122211123322433233999432232222212221239999994332232222221133322234444449aaa99a994439a',
    '22112222334433231122276222222222122222232223333222223222122122234399999433223222111123232133454449aaaaaa44a934aa',
    '222122232233332322221671221222222233322111212221112221122211222444999993232221221222332333434449aaa99aaaa945a44a',
    '221011222222232122221671111122221222222222222222211213321111222434439933332212122223333343444449aaa99999aaa5444a',
    '222111222222222222221671222112222222222222222222211222211211222233333333321011211223233344444999aa999999a944444a',
    '332111122222222222221672222222121122122222111111222222221112222223332332322101121212234434444aaaa9999aaaaa54444a',
    '34221122232222222222167229993212112222222222222118122221122221111233332321122212221232334344aaaa9999aaaaaaa44449',
    '33422222222222222222868339939822122222112222333222222222221221122221232221122222222223333444aaaa9999aaaaaa9aa449',
    '32331222222222222222868999999922222222122233333223333322222222111122222221223222322123333444aaa99999aa9aaa9a444a',
    '43232222222222222222862999999332222222223332333444434444333333332222221222233323323223334444aaa99999aaaaaaa9444a',
    '43222222222222322222872999999922222223323323344944444444433344343332112223223333432333333455aaa99999aaaaaa994a5a',
    '432232222222222222228722999993222232333333344492222333344333334334432111123433333343333344459aaa99999aaa9999a44a',
    '333833222222222222227723332332222232333333333333333232233333322334433211124399443334333334444aaa99999999999a544a',
    '4333843212222222212277222223222223333333322343333333332334323333343332221234449544333233333444aaa99999999995544a',
    '4443323321212222222287232222222333333332223443222323323333442333343344221334449a444433233334a45aaa99999999944449',
    '3433333332210122222217133323343333333333344443222222222332344322324434222239449944433233233334a9aaa9999999544a44',
    '3334332344222112222216833334443333444333344322123323223233244432222433332223333444433333234333499aaaaaaaaa45a34a',
    '4333432233433322222238633333343444433333432111222223333322234433332234332233333444443343233333449a99aaaa95444444',
    '43333444383444333443386834443334443333443110123222222333323233433432243222333343333333432223324545a4aa444444333a',
    '3333224443433333343338763443334443333442111133333433323333332333343222232232333323343333223333444445444444443339',
    '4333322344433333223448768333443433343332118333333333323343332333243322223232232333433333332343333334443344333334',
    '4333332234444343334438768333433433349442112333333343333334333334343332213322232233233333333333333333444433343334',
    '4443343223433344334387767343334343349a43113332443344343334433344444433203322222233333322333333333344333332234449',
    '4344333431222334324387767343344323449943233333333334433233433343444432103322223333333222233332333333333223333339',
    '9333333344333334224377777344443222349333333233333333443233333434344432213332223333333223233333333333333333433334',
    '9433444434444444284377777444337122333432233233333333343233344444444433333333222332233323333333333333333333333239',
    '9434444444433444284377778332221112233222334433333332333233433344443222332228221223222323333333333333333211123349',
    '94334444444444443732777783212210123212223334443332323333323433344322234223333232233333333333333333333333333445aa',
    '92234444444444443788777782233210122112333434443333322423322333343432333344444444323333333343333334333333344aa55a',
    '9222333444444444387877777222217111222222334444343333133233333333333333334542344454333322333444333333343349a5555a',
    '922233334444444327777777712222212202222333434434333321322233322222233333343332333443333233333433344445544544555a',
    '93223333222233332777777778821123211222233343343233434222111222223333343322223322244334333334333344455555a545555a',
    '932344432222333327777777788211322223222333343443334444333211222333333332333333223343333333333344444445555a55555a',
    '9224445322233394387777777782113333333344333433443334323333333323333333333333333233443333333334544455a5555b55444a',
    '922444432333999948777776777222333333443444434333433333333334433333322333344433333434332233334555aa545555555444ba',
    '92234432333299a9927777767773213333434444444443333334433333344433332332334444333444344322333454455445555555444554',
    '92223233333349aa437777777778123334454454454553333233343334443222234323444434333444344322334554454455555544444444',
    '933223233333499442777777777132333444455555455433221234322233222333332343433333334334332234455544444444444455445a',
    '933223223332399948777777767233333444455544a55432232233322122222221332233334333433333321344455544544444444442883a',
    '93321223333333342877777776723333354a45a9a55555322211234333322233212232233444443333333124444555454433444328666673',
    '43222222123333332777777777723333345555a99a5543432221124333233333222333233333443433332244444555544433448676666003',
    '4311232222322333177776777671332234455599955544433333222223333223222223333333232233333444544454434333343776700013',
    '93212322223223338677776777782211245a5455545544433333333333333223323223334343333333344444444444333343118776780112',
    '9322233332222333877776667778222123455455545554433334322333333213334333334455544444444444444443344480667667077708',
    '9211223333122233877776667778322233445555555544432233233333333234444444344444544444454444444333444372111770000001',
    '9182394444322233867777767777321128445545554443233333334444333344444444344444444344444443443344444801010710001008',
    '9994333394443332867677666777881311344555444333944344433449433444444544444444443443333433344443888011116700101001',
    '9333333449444333866677667777182382244444432399944434444333444444432243444444444444444434332281111110117808818111',
    '9444333444444433866767667677882272232233339944444434443333343443222333443333344443332222211611111001233333333222',
    '9994333444444443866767667677872178333344994444443333323334434332222332281110072322222217111770100133333333322333',
    '9433333344444443877667666678762167333444444444333332333443233232433210011201111012332176116777002333333333323323',
    '9433333334444433866766676777761076843434444332233322234432333322211111122211111101211078111221133333333333332223',
    '9433333333334433276766677777678077683334443322333322222233332331111211221111100000111111122222333333333333333333',
    '9322222344233344276666667777671077768343333223333334332233323211222222211111000012222222233222333333333333333323',
    '9322222333433333376666667777671167766832123333328111233332321112212222222111100122222222333222223333334333333333',
    '9322222243233333486677667777667267777611122232111100013322111222222211111121012222223232222222223333333333322232',
    '9222332332322333386776667777676876767678222211211111001111122222222221111101223222222221812322123433333333188218',
    '2001233333443233387776677667666687666766811122221111111112222222222221118012222212221122281222882432824888882882',
    '9800082222222222286776677667766677767766602210011112112221112222111111011222222181112822222222228233188822822823',
    '2888001222222110086776767666766667767777678770770011221218822122101112222211112888888877801182288232288822222223',
    '2818817011110777777777766666776666777777776777700701222282181223123222212211822111888828888881881222822222288823',
    '8811081110700817877777766776676676777776777118000788812322211213222322212222222212223222333822288112322242271223',
    '8181181081188117777877677676666776777677777111077128811187122213222222222221778701122222233222222233212321228188',
    '8780000811771187778767677667666767777677777111761222121887181188823112211111117780788111232112221234381211322072',
    '8777711100811177777766767767767766766777777116612222122100181187781102122121221211700078180112188123322182222202',
    '2876701107811877777776787777777676777777777868101211108822782788781100122222122211117110121822222212232288122232',
    '8178888118812877778677777777677776777677767768887077087842882213788107121818010708888000111111112288188888222222',
    '2888188818811877777667677777676776777677677677887888776828888232707828811787770117811108101110122221072881222222',
    '8888888811111877777766677777676777767776677777176770787888878728618128700707871117232221600007112221078100777008',
    '8888870111111877777766678777766677667777777767876067089828872122612017767668981228888187777776718210006000000008',
    '8878888018818877766777777776667677667777677766771000667880668142118666677777800707882881887777817807881128088778',
    '8888881882228877776677777676767677777667677766778817760778776710877778760667006666682881882828767771222212233218',
    '8818811808882887776667767776766777766676678766667877788888888877788888006006766777888817783321888811101228810112',
    '8118881788887877766777777676666778766676678766676677788187822287877777117777777118818811082228237133878888000234',
    '8700011788887876776677777667666767776677668767777677777778128886677888006777666111118112808942116129888888008882',
    '8887778888888877777677677777766777766676666766777767777768800077888888887777787601888612811008066088888777888888',
    '8887888888888888777677678777766777766666676666676767778777777777888888888828888860777718111101212211287077888788',
    '8177708878888887777777678766667776766666677666776776888888888888887788888888878888812868018101222222287876687888',
    '8877787888888888887777777766667776676666667666777776888888777787777788888888888222211887111100111111877887788878',
    '8777888888818888888777766786667786676666666776777766788888888888678777777778828222227828111816600000778877888878',
    '7077887888888888888877766787676677666667776666666777888888888888778788788688228882887888711087777677677878788882',
    '8888889992828888998887767788677777777777877777677778888888888888888828822788870011117888778777888788888888882888',
  ];

  const STARRY_MAP_DATA = new Uint8Array(STARRY_MAP_W * STARRY_MAP_H);
  for (let y = 0; y < STARRY_MAP_H; y++) {
    const row = STARRY_MAP_ROWS[y];
    for (let x = 0; x < STARRY_MAP_W; x++) {
      STARRY_MAP_DATA[y * STARRY_MAP_W + x] = parseInt(row[x], 16);
    }
  }

  // Real Van Gogh star & moon highlight coordinates in assets/starry-night.jpg normalized UV space
  const STARRY_STARS = [
    { u: 0.104, v: 0.042, r: 0.036, freq: 3, phase: 0.4, scale: 1.0 },  // top-left star
    { u: 0.23, v: 0.034, r: 0.024, freq: 4, phase: 2.1, scale: 0.72 },  // top-mid-left star
    { u: 0.338, v: 0.046, r: 0.028, freq: 3, phase: 4.0, scale: 0.85 }, // top-center star
    { u: 0.414, v: 0.062, r: 0.024, freq: 5, phase: 1.2, scale: 0.75 }, // top-center-right small star
    { u: 0.612, v: 0.086, r: 0.038, freq: 2, phase: 3.3, scale: 1.05 }, // upper-right bright star
    { u: 0.239, v: 0.172, r: 0.034, freq: 3, phase: 5.1, scale: 1.05 }, // star right of cypress tip (desktop visible)
    { u: 0.707, v: 0.228, r: 0.034, freq: 4, phase: 0.9, scale: 1.0 },  // star left of moon (desktop visible)
    { u: 0.32, v: 0.322, r: 0.026, freq: 5, phase: 2.7, scale: 0.85 },  // central swirl star (desktop visible)
    { u: 0.046, v: 0.452, r: 0.022, freq: 4, phase: 4.5, scale: 0.78 }, // far-left small star (desktop visible)
    { u: 0.132, v: 0.48, r: 0.032, freq: 3, phase: 1.8, scale: 1.0 },   // star left of cypress trunk (desktop visible)
    { u: 0.356, v: 0.526, r: 0.044, freq: 2, phase: 0.2, scale: 1.25 }, // Venus / morning star (desktop visible)
    { u: 0.892, v: 0.185, r: 0.055, freq: 2, phase: 3.8, scale: 1.15, isMoon: true }, // crescent moon glint
  ];

  function clamp01(v) {
    return v <= 0 ? 0 : v >= 1 ? 1 : v;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp01((x - edge0) / (edge1 - edge0));
    return t * t * (3 - 2 * t);
  }

  /* Bilinear interpolation across the 104x38 Creation of Adam hands heightmap.
     Maps normalized hero coords (nx in [0..1], ny in [0.30..0.95]) so the reaching
     hands frame cleanly below the centered hero headline & CTA. */
  function sampleHandsMask(nx, ny) {
    if (nx < 0 || nx > 1 || ny < 0.3 || ny > 0.95) return 0;
    const u = nx * (GRID_W - 1);
    const v = ((ny - 0.3) / 0.65) * (GRID_H - 1);
    const x0 = Math.floor(u);
    const y0 = Math.floor(v);
    const x1 = Math.min(GRID_W - 1, x0 + 1);
    const y1 = Math.min(GRID_H - 1, y0 + 1);
    const tx = u - x0;
    const ty = v - y0;

    const a = HANDS_DATA[y0 * GRID_W + x0];
    const b = HANDS_DATA[y0 * GRID_W + x1];
    const c = HANDS_DATA[y1 * GRID_W + x0];
    const d = HANDS_DATA[y1 * GRID_W + x1];

    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  }

  /* Recreates the reference video cycle (~11s):
     0.00..0.28: Clear Creation of Adam hands
     0.28..0.52: Sweeping dissolve into halftone dot-matrix waves
     0.52..0.74: Flowing horizontal dot clouds across hero
     0.74..1.00: Re-coalesce back into the sharp hands */
  function sampleWaveDensity(nx, ny, t, pointer) {
    const cycle = (((t % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS) / CYCLE_SECONDS;

    const dissolveIn = smoothstep(0.28, 0.46, cycle - nx * 0.06);
    const coalesceOut = smoothstep(0.74, 0.92, cycle - (1 - nx) * 0.06);
    const dissolve = clamp01(dissolveIn * (1 - coalesceOut));

    const px = pointer && pointer.active ? nx - pointer.x : 0;
    const py = pointer && pointer.active ? ny - pointer.y : 0;
    const pointerWave = pointer && pointer.active ? Math.exp(-(px * px + py * py) * 20) * 0.045 : 0;

    // Sharp base hands silhouette
    const sharpHands = sampleHandsMask(nx, ny);
    let density;

    if (dissolve <= 0.001) {
      // Crisp, immediately readable Creation of Adam hands with gentle living shimmer
      const shimmer = 0.97 + 0.03 * Math.sin(nx * 14 + t * 1.4) * Math.cos(ny * 10 - t * 1.1);
      density = sharpHands * shimmer + pointerWave * 0.35;
    } else {
      // Wave displacement & vertical spread dissolving the hands into flowing halftone ribbons
      const waveOffset =
        dissolve *
        (0.08 * Math.sin(nx * 6.5 - t * 1.35 + ny * 3.0) +
          0.045 * Math.cos(nx * 13.0 + t * 0.95) +
          pointerWave);
      const spread = 0.06 + 0.14 * dissolve;

      const sCenter = sampleHandsMask(nx + waveOffset * 0.35, ny + waveOffset * 0.55);
      const sUp = sampleHandsMask(nx - waveOffset * 0.25, ny - spread);
      const sDown = sampleHandsMask(nx + waveOffset * 0.25, ny + spread);
      const diffusedHands = 0.46 * sCenter + 0.27 * sUp + 0.27 * sDown;

      // Flowing horizontal halftone dot-matrix wave bands bridging the hands during morph
      const band1 = Math.exp(-Math.pow((ny - (0.56 + 0.14 * Math.sin(nx * 5.2 - t * 1.1))) / 0.13, 2));
      const band2 = Math.exp(-Math.pow((ny - (0.64 + 0.12 * Math.cos(nx * 3.9 + t * 0.85))) / 0.15, 2));
      const ripple = 0.72 + 0.28 * Math.sin(nx * 26 - t * 2.2 + ny * 12);
      const cloudBands = Math.max(band1, band2 * 0.85) * ripple * 0.78;

      const morphed = diffusedHands * (1 - 0.35 * dissolve) + cloudBands * dissolve;
      density = sharpHands * (1 - dissolve) + morphed * dissolve;
    }

    // Gentle top-center clear-zone fade only behind headline/subtitle/CTA so hands stay 100% clear
    const cx = (nx - 0.5) / 0.28;
    const cy = (ny - 0.19) / 0.16;
    const textMask = 1 - 0.88 * Math.exp(-(cx * cx + cy * cy) * 1.45);
    density *= textMask;

    // Soft bottom fade
    density *= clamp01((1 - ny) / 0.06);

    // Interactive hover spotlight clearing & feathering black dots around revealed fresco
    const strength =
      pointer && typeof pointer.strength === 'number'
        ? clamp01(pointer.strength)
        : pointer && pointer.active
          ? 1
          : 0;
    if (strength > 0.01) {
      const rx = (pointer && pointer.radiusX) || 0.12;
      const ry = (pointer && pointer.radiusY) || 0.22;
      const dLens = Math.hypot((nx - pointer.x) / rx, (ny - pointer.y) / ry);
      if (dLens < strength * 0.62) return 0;
      if (dLens < strength * 1.12) {
        density *= smoothstep(strength * 0.62, strength * 1.12, dLens);
      }
    }

    return clamp01(Math.pow(clamp01(density), 1.05));
  }

  function cellNoise(nx, ny) {
    const n = Math.sin(nx * 127.1 + ny * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }

  function getStarryCoverTransform(viewW, viewH) {
    const vw = viewW || STARRY_IMG_W;
    const vh = viewH || STARRY_IMG_H;
    const scale = Math.max(vw / STARRY_IMG_W, vh / STARRY_IMG_H);
    const rw = STARRY_IMG_W * scale;
    const rh = STARRY_IMG_H * scale;
    return {
      vw,
      vh,
      rw,
      rh,
      ox: (vw - rw) * 0.5,
      oy: (vh - rh) * 0.42,
    };
  }

  function getStarrySurge(nx, t) {
    const cycle = (((t % STARRY_CYCLE_SECONDS) + STARRY_CYCLE_SECONDS) % STARRY_CYCLE_SECONDS) / STARRY_CYCLE_SECONDS;
    const surgeIn = smoothstep(0.24, 0.44, cycle - nx * 0.08);
    const coalesceOut = smoothstep(0.72, 0.94, cycle - (1 - nx) * 0.08);
    return clamp01(surgeIn * (1 - coalesceOut));
  }

  function sampleStarrySparkle(u, v, t) {
    const omega = TAU / STARRY_CYCLE_SECONDS;
    let maxSpark = 0;
    for (let i = 0; i < STARRY_STARS.length; i++) {
      const s = STARRY_STARS[i];
      const du = u - s.u;
      const dv = v - s.v;
      const d = Math.hypot(du, dv);
      if (d > s.r) continue;
      const pulse = Math.pow(0.5 + 0.5 * Math.sin(t * omega * s.freq + s.phase), 4);
      const radial = Math.exp(-(d * d) / (s.r * s.r * 0.22));
      const cross =
        Math.exp(-Math.abs(du) * 150) * Math.exp(-Math.abs(dv) * 32) +
        Math.exp(-Math.abs(dv) * 150) * Math.exp(-Math.abs(du) * 32);
      const shape = clamp01(radial * 0.85 + cross * 0.75);
      const val = pulse * shape * (s.isMoon ? 0.55 : 1);
      if (val > maxSpark) maxSpark = val;
    }
    return clamp01(maxSpark);
  }

  function getStarryLensCalm(nx, ny, pointer) {
    const strength =
      pointer && typeof pointer.strength === 'number'
        ? clamp01(pointer.strength)
        : pointer && pointer.active
          ? 1
          : 0;
    if (strength <= 0.01) return { strength: 0, dLens: 99, lensCalm: 1 };
    const rx = (pointer && pointer.radiusX) || 0.12;
    const ry = (pointer && pointer.radiusY) || 0.22;
    const dLens = Math.hypot((nx - pointer.x) / rx, (ny - pointer.y) / ry);
    return {
      strength,
      dLens,
      lensCalm: smoothstep(strength * 0.85, strength * 1.8, dLens),
    };
  }

  /* Pure zero-allocation Van Gogh "The Starry Night" (1889) halftone sampler matched 1-to-1
     to assets/starry-night.jpg (object-fit: cover; object-position: center 42%), with Services-style
     flowing wave surges and twinkling starlight. Returns a bucket index in [-1 .. STARRY_BUCKETS.length - 1]. */
  function sampleStarryNightBucket(nx, ny, t, pointer, viewW, viewH) {
    if (nx < 0 || nx > 1 || ny < 0 || ny > 0.96) return -1;

    // Seamless mist fade at very bottom so canvas melts cleanly into gallery linen (#faf8f3)
    if (ny > 0.89) {
      const keep = (0.96 - ny) / 0.07;
      if (cellNoise(nx, ny) > keep) return -1;
    }

    // Hover spotlight lens revealing the underlying full-render oil painting
    const { strength, dLens, lensCalm } = getStarryLensCalm(nx, ny, pointer);
    if (strength > 0.01) {
      if (dLens < strength * 0.62) return -1;
      if (dLens < strength * 1.12) {
        const rimFrac = (dLens - strength * 0.62) / (strength * 0.5);
        if (cellNoise(nx, ny) > rimFrac * rimFrac) return -1;
      }
    }

    // Exact match to CSS object-fit: cover; object-position: center 42% on assets/starry-night.jpg
    const { vw, vh, rw, rh, ox, oy } = getStarryCoverTransform(viewW, viewH);
    const uBase = clamp01((nx * vw - ox) / rw);
    const vBase = clamp01((ny * vh - oy) / rh);

    // Living 12s harmonic wave advection (inspired by Services' breathing wave-ribbon cycle)
    const omega = TAU / STARRY_CYCLE_SECONDS;
    const phase1 = t * omega * 2;
    const phase2 = t * omega;
    const surge = getStarrySurge(nx, t) * lensCalm;
    const skyWeight = (1 - smoothstep(0.58, 0.76, vBase)) * smoothstep(0.22, 0.32, uBase);
    const cypressSway =
      (1 - smoothstep(0.28, 0.36, uBase)) * smoothstep(0.1, 0.18, uBase) * (1 - smoothstep(0.55, 0.88, vBase));

    const waveAmp = (0.012 + 0.044 * surge) * lensCalm;
    const du =
      skyWeight * waveAmp * Math.sin(vBase * 16 - phase1 + uBase * 8) +
      cypressSway * (0.008 + 0.022 * surge) * lensCalm * Math.sin(vBase * 12 - phase1);
    const dv =
      (skyWeight * (0.009 + 0.032 * surge) + 0.006 * surge) *
      lensCalm *
      Math.cos(uBase * 18 - phase2 + vBase * 10);

    const col = Math.min(STARRY_MAP_W - 1, Math.max(0, Math.round(clamp01(uBase + du) * (STARRY_MAP_W - 1))));
    const row = Math.min(STARRY_MAP_H - 1, Math.max(0, Math.round(clamp01(vBase + dv) * (STARRY_MAP_H - 1))));
    const baseBucket = STARRY_MAP_DATA[row * STARRY_MAP_W + col];

    // Halftone star sparkle boost aligned to Van Gogh's stars (locked inside hover spotlight)
    const spark = sampleStarrySparkle(uBase + du * 0.45, vBase + dv * 0.45, t) * lensCalm;
    if (spark > 0.72) return 12;
    if (spark > 0.42) return 11;
    if (spark > 0.22 && baseBucket <= 5) return 10;

    // Services-inspired flowing wave ribbons across the night sky & swirl currents
    if (baseBucket <= 5) {
      const ripple = Math.sin(uBase * 24 - phase1 + vBase * 12) + 0.45 * Math.cos(uBase * 11 + phase2 - vBase * 16);
      if (surge > 0.1 && baseBucket <= 1 && ripple < -0.55 && cellNoise(nx, ny) < surge * 0.42) {
        return -1;
      }
      const shift = Math.round(ripple * (1.05 + 1.15 * surge) * lensCalm);
      return Math.max(0, Math.min(5, baseBucket + shift));
    }

    // Gentle wind-light shimmer along cypress upper flame & hills during wave surges
    if (baseBucket >= 6 && baseBucket <= 8 && surge > 0.15 && cypressSway > 0.2) {
      const shimmer = Math.round(Math.sin(vBase * 22 - phase1 + uBase * 16) * 0.9 * surge);
      return Math.max(6, Math.min(8, baseBucket + shimmer));
    }

    // Starlight & moon halo twinkle synchronized with the 12s harmonic loop
    if (baseBucket >= 9) {
      const twinkle = Math.sin(uBase * 34 + vBase * 28 - phase1);
      if (baseBucket === 9 && twinkle > 0.72 * (2 - lensCalm)) return 10;
      if (baseBucket === 10 && twinkle < -0.75 * (2 - lensCalm)) return 9;
      if (baseBucket === 10 && twinkle > 0.85 * (2 - lensCalm)) return 11;
    }

    return baseBucket;
  }

  function sampleStarryNightDot(nx, ny, t, pointer, viewW, viewH) {
    const bucket = sampleStarryNightBucket(nx, ny, t, pointer, viewW, viewH);
    if (bucket < 0 || bucket >= STARRY_BUCKETS.length) return null;
    return { bucket, fill: STARRY_BUCKETS[bucket].fill };
  }

  /* Pure zero-allocation carved old walnut + patinated gilt museum frame halftone sampler.
     Features distinct plank grains per rail, swirling cathedral rings, organic burl knots,
     wood pores, double-bead molding, 45-deg miter joints, and beaded gilt inner slip. */
  function sampleWalnutFrameBucket(nx, ny, t, pointer, borderX, borderY) {
    const bx = borderX && borderX > 0 ? borderX : 0.06;
    const by = borderY && borderY > 0 ? borderY : 0.095;
    if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return -1;
    if (nx > bx && nx < 1 - bx && ny > by && ny < 1 - by) return -1;

    const dx = nx <= bx ? nx / bx : nx >= 1 - bx ? (1 - nx) / bx : 2;
    const dy = ny <= by ? ny / by : ny >= 1 - by ? (1 - ny) / by : 2;
    const u = clamp01(Math.min(dx, dy));
    const onHorizontal = dy <= dx;
    const along = onHorizontal ? nx : ny;

    // Distinct cut wood plank seed for each of the 4 frame rails
    const railSeed = onHorizontal ? (ny < 0.5 ? 0.0 : 2.1) : nx < 0.5 ? 4.3 : 6.7;

    const inCorner = dx < 1.15 && dy < 1.15;
    const miterDiff = inCorner ? Math.abs(dx - dy) : 1;
    const cornerAcanthus = inCorner
      ? 0.52 * Math.cos(Math.atan2(dy - 0.5, dx - 0.5) * 4) +
        0.24 * Math.sin(Math.hypot(dx - 0.52, dy - 0.52) * 26)
      : 0;

    // Elliptical organic walnut burl knots distorting surrounding growth rings
    const knotPosA = 0.24 + 0.08 * Math.sin(railSeed + 0.7);
    const knotPosB = 0.71 - 0.07 * Math.cos(railSeed * 1.3);
    const dKA2 = Math.pow((along - knotPosA) * 7.5, 2) + Math.pow((u - 0.52) * 3.2, 2);
    const dKB2 = Math.pow((along - knotPosB) * 8.5, 2) + Math.pow((u - 0.48) * 3.4, 2);
    const knotWarp = 2.1 * Math.exp(-dKA2 * 3.8) - 1.8 * Math.exp(-dKB2 * 4.2);
    const knotDark = -2.2 * Math.exp(-dKA2 * 16.0) - 2.0 * Math.exp(-dKB2 * 18.0);

    // Layered cathedral walnut growth rings (sharper dark latewood bands + broad warm earlywood)
    const ringPhase =
      u * 22 +
      3.4 * Math.sin(along * 6.2 + railSeed) +
      1.35 * Math.sin(along * 16.8 + railSeed * 1.7) +
      0.55 * Math.cos(along * 37.0) +
      knotWarp;
    const grain = Math.sin(ringPhase) - 0.35 * Math.sin(ringPhase * 2);
    const pore = cellNoise(Math.floor(along * 110), Math.floor(u * 24 + railSeed * 7)) > 0.87 ? -1.4 : 0;

    // Seamless 10s gallery spotlight sweep + living wood-grain shimmer + pointer catchlight
    const phase = t * (TAU / WALNUT_CYCLE_SECONDS);
    const sweep = 1.05 * Math.sin((nx * 1.4 + ny * 0.9) * Math.PI - phase);
    const grainPulse = 0.36 * Math.sin(along * 18 - phase * 2 + u * 8);

    const px = pointer && pointer.active ? nx - pointer.x : 0;
    const py = pointer && pointer.active ? ny - pointer.y : 0;
    const pointerSheen = pointer && pointer.active ? Math.exp(-(px * px + py * py) * 18) * 1.8 : 0;

    // Top & left bevels catch overhead museum gallery lighting
    const bevelBias = (ny < 0.5 ? 0.35 : -0.22) + (nx < 0.5 ? 0.18 : -0.12);
    const light = sweep + grainPulse + pointerSheen + cornerAcanthus + bevelBias;

    // Stepped classical museum molding profile from outside rim (u=0) to inner video rabbet (u=1)
    if (u < 0.08) {
      return light > 0.7 ? 2 : light > 0.1 ? 1 : 0;
    }

    if (u < 0.2) {
      // Sculpted outer carved bead ridge catching warm walnut catchlight
      const tone = Math.round(5.4 + grain * 1.2 + pore * 0.6 + light * 1.25);
      return Math.max(3, Math.min(8, tone));
    }

    if (u < 0.32) {
      // Crisp dark flute groove
      const tone = Math.round(1.4 + grain * 0.9 + light * 0.95);
      return Math.max(0, Math.min(4, tone));
    }

    if (u < 0.72) {
      // Broad crowned old walnut plank rail: cathedral rings, burl knots, pores & 45-deg miter joints
      if (miterDiff < 0.055) {
        return light > 0.45 ? 2 : 0;
      }
      const tone = Math.round(4.4 + grain * 1.65 + knotDark + pore + light * 1.3);
      return Math.max(1, Math.min(8, tone));
    }

    if (u < 0.8) {
      // Deep shadow channel framing the antique gilt fillet
      return light > 0.8 ? 2 : light > 0.15 ? 1 : 0;
    }

    if (u < 0.93) {
      // Patinated antique bronze/gilt inner fillet with rhythmic beaded highlights
      const bead = Math.sin(along * 145) > 0.15 ? 1 : 0;
      if (inCorner && cornerAcanthus > 0.12) return 10;
      return light > 0.15 || bead > 0 ? 10 : 9;
    }

    // Deep recessed rabbet shadow against the video edge
    return 0;
  }

  function sampleWalnutFrameDot(nx, ny, t, pointer, borderX, borderY) {
    const bucket = sampleWalnutFrameBucket(nx, ny, t, pointer, borderX, borderY);
    if (bucket < 0 || bucket >= WALNUT_BUCKETS.length) return null;
    return { bucket, fill: WALNUT_BUCKETS[bucket].fill };
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      sampleHandsMask,
      sampleWaveDensity,
      sampleStarryNightBucket,
      sampleStarryNightDot,
      STARRY_BUCKETS,
      STARRY_STARS,
      sampleStarrySparkle,
      sampleWalnutFrameBucket,
      sampleWalnutFrameDot,
      WALNUT_BUCKETS,
    };
    return;
  }

  function mountHeroWave(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const mode = canvas.getAttribute('data-hero-wave') || 'hands';
    const isStarry = mode === 'starry-night';
    const isWalnut = mode === 'walnut-frame';
    const hasReveal = !isWalnut;
    const activeBuckets = isWalnut ? WALNUT_BUCKETS : isStarry ? STARRY_BUCKETS : BUCKETS;

    const host = canvas.parentElement || canvas;
    const revealEl = hasReveal ? host.querySelector('[data-hero-reveal]') : null;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pointer = { x: 0.5, y: 0.5, active: false };
    const smoothPointer = { x: 0.5, y: 0.5, active: false, strength: 0, radiusX: 0.12, radiusY: 0.22 };

    let width = 0;
    let height = 0;
    let dpr = 1;
    let step = 7;
    let cols = 0;
    let rows = 0;
    let invCols = 1;
    let invRows = 1;
    let revealMaxPx = 165;
    let borderX = 0.06;
    let borderY = 0.095;
    let time = 0.4; // Starts directly on crisp focal composition
    let lastTs = 0;
    let lastRenderTs = 0;
    let rafId = 0;
    let inView = true;
    let covered = host.dataset.curtainCovered === 'true';
    let lastMx = '';
    let lastMy = '';
    let lastMr = '';
    let lastRevealActive = false;

    const bucketPoints = activeBuckets.map(() => []);
    let bucketSprites = [];
    let uBaseByCol = new Float32Array(0);
    let vBaseByRow = new Float32Array(0);
    let cellNoiseGrid = new Float32Array(0);
    let surgeByCol = new Float32Array(0);
    const starPulses = new Float32Array(STARRY_STARS.length);

    function syncRevealVars() {
      if (!pointer.active && smoothPointer.strength < 0.004) {
        smoothPointer.strength = 0;
      }
      smoothPointer.radiusX = revealMaxPx / Math.max(1, width);
      smoothPointer.radiusY = revealMaxPx / Math.max(1, height);
      smoothPointer.active = smoothPointer.strength > 0.01;
      if (!revealEl) return;

      const nextActive = smoothPointer.active;
      if (nextActive || lastRevealActive) {
        const mx = (smoothPointer.x * width).toFixed(1) + 'px';
        const my = (smoothPointer.y * height).toFixed(1) + 'px';
        const mr = (smoothPointer.strength * revealMaxPx).toFixed(1) + 'px';
        if (mx !== lastMx) {
          revealEl.style.setProperty('--mx', mx);
          lastMx = mx;
        }
        if (my !== lastMy) {
          revealEl.style.setProperty('--my', my);
          lastMy = my;
        }
        if (mr !== lastMr) {
          revealEl.style.setProperty('--mr', mr);
          lastMr = mr;
        }
      }
      if (nextActive !== lastRevealActive) {
        revealEl.classList.toggle('is-active', nextActive);
        lastRevealActive = nextActive;
      }
    }

    function buildBucketSprites() {
      const radiusScale = isStarry ? step / 7 : 1;
      bucketSprites = activeBuckets.map((bucket) => {
        const r = bucket.radius * radiusScale;
        const cssSize = Math.ceil((r + 1.5) * 2);
        const halfCss = cssSize * 0.5;
        const spr = document.createElement('canvas');
        spr.width = Math.max(1, Math.ceil(cssSize * dpr));
        spr.height = Math.max(1, Math.ceil(cssSize * dpr));
        const sctx = spr.getContext('2d');
        if (sctx) {
          sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          sctx.fillStyle = bucket.fill;
          sctx.beginPath();
          sctx.arc(halfCss, halfCss, r, 0, TAU);
          sctx.fill();
        }
        return { canvas: spr, cssSize, halfCss };
      });
    }

    function resize() {
      const rect = host.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);

      if (isWalnut) {
        step = width < 768 ? 5 : 4;
        const cs = window.getComputedStyle(host);
        const padX = parseFloat(cs.paddingLeft) || 28;
        const padY = parseFloat(cs.paddingTop) || 28;
        borderX = Math.min(0.45, (padX + 2) / width);
        borderY = Math.min(0.45, (padY + 2) / height);
      } else if (isStarry) {
        step = width < 768 ? 10 : 9;
        revealMaxPx = width < 768 ? 115 : 165;
      } else {
        step = width < 768 ? 9 : 7;
        revealMaxPx = width < 768 ? 115 : 165;
      }

      cols = Math.ceil(width / step);
      rows = Math.ceil(height / step);
      invCols = 1 / Math.max(1, cols - 1);
      invRows = 1 / Math.max(1, rows - 1);

      if (isStarry) {
        const cover = getStarryCoverTransform(width, height);
        uBaseByCol = new Float32Array(cols);
        vBaseByRow = new Float32Array(rows);
        surgeByCol = new Float32Array(cols);
        cellNoiseGrid = new Float32Array(cols * rows);
        for (let col = 0; col < cols; col++) {
          const nx = col * invCols;
          uBaseByCol[col] = clamp01((nx * cover.vw - cover.ox) / cover.rw);
        }
        for (let row = 0; row < rows; row++) {
          const ny = row * invRows;
          vBaseByRow[row] = clamp01((ny * cover.vh - cover.oy) / cover.rh);
          const rowBase = row * cols;
          for (let col = 0; col < cols; col++) {
            cellNoiseGrid[rowBase + col] = cellNoise(col * invCols, ny);
          }
        }
      }

      buildBucketSprites();

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      lastMx = '';
      lastMy = '';
      lastMr = '';
      syncRevealVars();

      if (reducedMotion || !rafId) renderFrame(time);
    }

    function drawStarSparkles(ctx, t, pointer, viewW, viewH) {
      const { rw, rh, ox, oy } = getStarryCoverTransform(viewW, viewH);
      const omega = TAU / STARRY_CYCLE_SECONDS;

      ctx.save();
      for (let i = 0; i < STARRY_STARS.length; i++) {
        const s = STARRY_STARS[i];
        const sx = ox + s.u * rw;
        const sy = oy + s.v * rh;
        if (sx < -20 || sx > viewW + 20 || sy < -20 || sy > viewH * 0.9) continue;

        const nx = sx / Math.max(1, viewW);
        const ny = sy / Math.max(1, viewH);
        const { strength, dLens } = getStarryLensCalm(nx, ny, pointer);
        const lensFade = strength > 0.01 ? smoothstep(strength * 0.75, strength * 1.25, dLens) : 1;
        if (lensFade <= 0.02) continue;

        const surge = getStarrySurge(nx, t);
        const rawPulse = Math.pow(0.5 + 0.5 * Math.sin(t * omega * s.freq + s.phase), 3.2);
        const spark = rawPulse * (s.isMoon ? 0.52 : 1) * lensFade;
        if (spark < 0.08) continue;

        const driftAmp = (0.65 + 1.95 * surge) * lensFade;
        const x = sx + driftAmp * Math.sin(ny * 10 - t * omega * 2 + nx * 6);
        const y = sy + driftAmp * 0.72 * Math.cos(nx * 11 - t * omega + ny * 8);

        const rayLen = s.scale * (6 + 14 * spark);
        const diagLen = rayLen * 0.45;
        const coreR = s.scale * (1.35 + 1.4 * spark);

        ctx.globalAlpha = 0.22 * spark;
        ctx.fillStyle = '#FFF5B8';
        ctx.beginPath();
        ctx.arc(x, y, rayLen * 0.62, 0, TAU);
        ctx.fill();

        ctx.globalAlpha = 0.92 * spark;
        ctx.fillStyle = '#FFFDF0';
        ctx.beginPath();
        ctx.moveTo(x - rayLen, y);
        ctx.lineTo(x - coreR * 0.65, y - coreR * 0.65);
        ctx.lineTo(x, y - rayLen);
        ctx.lineTo(x + coreR * 0.65, y - coreR * 0.65);
        ctx.lineTo(x + rayLen, y);
        ctx.lineTo(x + coreR * 0.65, y + coreR * 0.65);
        ctx.lineTo(x, y + rayLen);
        ctx.lineTo(x - coreR * 0.65, y + coreR * 0.65);
        ctx.closePath();
        ctx.fill();

        ctx.globalAlpha = 0.55 * spark;
        ctx.strokeStyle = '#FFF5B8';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x - diagLen, y - diagLen);
        ctx.lineTo(x + diagLen, y + diagLen);
        ctx.moveTo(x + diagLen, y - diagLen);
        ctx.lineTo(x - diagLen, y + diagLen);
        ctx.stroke();

        ctx.globalAlpha = 0.98 * spark;
        ctx.fillStyle = '#FFFDF0';
        ctx.beginPath();
        ctx.arc(x, y, coreR, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    /* ponytail: Canvas 2D batched arcs stay <2ms/frame up to ~20k cells (~5-7px step).
       Upgrade to WebGL shader only if sub-4px grids on 4K displays are needed. */
    function renderFrame(t) {
      ctx.clearRect(0, 0, width, height);

      for (let b = 0; b < bucketPoints.length; b++) {
        bucketPoints[b].length = 0;
      }

      const offset = step * 0.5;
      const starryOmega = TAU / STARRY_CYCLE_SECONDS;
      const phase1 = t * starryOmega * 2;
      const phase2 = t * starryOmega;

      if (isStarry) {
        const cycle = (((t % STARRY_CYCLE_SECONDS) + STARRY_CYCLE_SECONDS) % STARRY_CYCLE_SECONDS) / STARRY_CYCLE_SECONDS;
        for (let col = 0; col < cols; col++) {
          const nx = col * invCols;
          const surgeIn = smoothstep(0.24, 0.44, cycle - nx * 0.08);
          const coalesceOut = smoothstep(0.72, 0.94, cycle - (1 - nx) * 0.08);
          surgeByCol[col] = clamp01(surgeIn * (1 - coalesceOut));
        }
        for (let sIdx = 0; sIdx < STARRY_STARS.length; sIdx++) {
          const s = STARRY_STARS[sIdx];
          starPulses[sIdx] = Math.pow(0.5 + 0.5 * Math.sin(t * starryOmega * s.freq + s.phase), 4) * (s.isMoon ? 0.55 : 1);
        }
      }

      const ptrStrength =
        typeof smoothPointer.strength === 'number'
          ? clamp01(smoothPointer.strength)
          : smoothPointer.active
            ? 1
            : 0;
      const hasPtr = ptrStrength > 0.01;
      const ptrX = smoothPointer.x;
      const ptrY = smoothPointer.y;
      const invRx = 1 / (smoothPointer.radiusX || 0.12);
      const invRy = 1 / (smoothPointer.radiusY || 0.22);
      const lensCut = ptrStrength * 0.62;
      const lensOuter = ptrStrength * 1.12;
      const lensRimSpan = ptrStrength * 0.5;
      const calmLow = ptrStrength * 0.85;
      const calmHigh = ptrStrength * 1.8;

      for (let row = 0; row < rows; row++) {
        const ny = row * invRows;
        if (isStarry && ny > 0.96) continue;
        const y = row * step + offset;
        const vBase = isStarry ? vBaseByRow[row] : 0;
        const rowBase = row * cols;

        for (let col = 0; col < cols; col++) {
          const nx = col * invCols;
          let idx;
          let dx = 0;
          let dy = 0;

          if (isWalnut) {
            idx = sampleWalnutFrameBucket(nx, ny, t, pointer, borderX, borderY);
            if (idx < 0) continue;
          } else if (isStarry) {
            const noise = cellNoiseGrid[rowBase + col];
            if (ny > 0.89 && noise > (0.96 - ny) / 0.07) continue;

            let lensCalm = 1;
            if (hasPtr) {
              const dlx = (nx - ptrX) * invRx;
              const dly = (ny - ptrY) * invRy;
              const dLens = Math.hypot(dlx, dly);
              if (dLens < lensCut) continue;
              if (dLens < lensOuter) {
                const rimFrac = (dLens - lensCut) / lensRimSpan;
                if (noise > rimFrac * rimFrac) continue;
              }
              lensCalm = smoothstep(calmLow, calmHigh, dLens);
            }

            const uBase = uBaseByCol[col];
            const rawSurge = surgeByCol[col];
            const surge = rawSurge * lensCalm;
            const skyWeight = (1 - smoothstep(0.58, 0.76, vBase)) * smoothstep(0.22, 0.32, uBase);
            const cypressSway =
              (1 - smoothstep(0.28, 0.36, uBase)) * smoothstep(0.1, 0.18, uBase) * (1 - smoothstep(0.55, 0.88, vBase));

            const waveAmp = (0.012 + 0.044 * surge) * lensCalm;
            const du =
              skyWeight * waveAmp * Math.sin(vBase * 16 - phase1 + uBase * 8) +
              cypressSway * (0.008 + 0.022 * surge) * lensCalm * Math.sin(vBase * 12 - phase1);
            const dv =
              (skyWeight * (0.009 + 0.032 * surge) + 0.006 * surge) *
              lensCalm *
              Math.cos(uBase * 18 - phase2 + vBase * 10);

            const mapCol = Math.min(STARRY_MAP_W - 1, Math.max(0, Math.round(clamp01(uBase + du) * (STARRY_MAP_W - 1))));
            const mapRow = Math.min(STARRY_MAP_H - 1, Math.max(0, Math.round(clamp01(vBase + dv) * (STARRY_MAP_H - 1))));
            const baseBucket = STARRY_MAP_DATA[mapRow * STARRY_MAP_W + mapCol];

            const su = uBase + du * 0.45;
            const sv = vBase + dv * 0.45;
            let maxSpark = 0;
            for (let sIdx = 0; sIdx < STARRY_STARS.length; sIdx++) {
              const s = STARRY_STARS[sIdx];
              const sdu = su - s.u;
              if (sdu > s.r || sdu < -s.r) continue;
              const sdv = sv - s.v;
              if (sdv > s.r || sdv < -s.r) continue;
              const d2 = sdu * sdu + sdv * sdv;
              const r2 = s.r * s.r;
              if (d2 > r2) continue;
              const radial = Math.exp(-d2 / (r2 * 0.22));
              const cross =
                Math.exp(-Math.abs(sdu) * 150) * Math.exp(-Math.abs(sdv) * 32) +
                Math.exp(-Math.abs(sdv) * 150) * Math.exp(-Math.abs(sdu) * 32);
              const shape = clamp01(radial * 0.85 + cross * 0.75);
              const val = starPulses[sIdx] * shape;
              if (val > maxSpark) maxSpark = val;
            }
            const spark = clamp01(maxSpark) * lensCalm;

            if (spark > 0.72) idx = 12;
            else if (spark > 0.42) idx = 11;
            else if (spark > 0.22 && baseBucket <= 5) idx = 10;
            else if (baseBucket <= 5) {
              const ripple = Math.sin(uBase * 24 - phase1 + vBase * 12) + 0.45 * Math.cos(uBase * 11 + phase2 - vBase * 16);
              if (surge > 0.1 && baseBucket <= 1 && ripple < -0.55 && noise < surge * 0.42) continue;
              const shift = Math.round(ripple * (1.05 + 1.15 * surge) * lensCalm);
              idx = Math.max(0, Math.min(5, baseBucket + shift));
            } else if (baseBucket >= 6 && baseBucket <= 8 && surge > 0.15 && cypressSway > 0.2) {
              const shimmer = Math.round(Math.sin(vBase * 22 - phase1 + uBase * 16) * 0.9 * surge);
              idx = Math.max(6, Math.min(8, baseBucket + shimmer));
            } else if (baseBucket >= 9) {
              const twinkle = Math.sin(uBase * 34 + vBase * 28 - phase1);
              if (baseBucket === 9 && twinkle > 0.72 * (2 - lensCalm)) idx = 10;
              else if (baseBucket === 10 && twinkle < -0.75 * (2 - lensCalm)) idx = 9;
              else if (baseBucket === 10 && twinkle > 0.85 * (2 - lensCalm)) idx = 11;
              else idx = baseBucket;
            } else {
              idx = baseBucket;
            }

            const driftAmp = (0.65 + 1.95 * rawSurge) * lensCalm;
            dx = driftAmp * Math.sin(ny * 10 - phase1 + nx * 6);
            dy = driftAmp * 0.72 * Math.cos(nx * 11 - phase2 + ny * 8);
          } else {
            const density = sampleWaveDensity(nx, ny, t, smoothPointer);
            if (density < activeBuckets[0].min) continue;
            idx = activeBuckets.length - 1;
            while (idx > 0 && density < activeBuckets[idx].min) idx--;
          }

          bucketPoints[idx].push(col * step + offset + dx, y + dy);
        }
      }

      for (let b = 0; b < activeBuckets.length; b++) {
        const pts = bucketPoints[b];
        if (!pts.length) continue;
        const spr = bucketSprites[b];
        if (!spr) continue;
        for (let i = 0; i < pts.length; i += 2) {
          ctx.drawImage(spr.canvas, pts[i] - spr.halfCss, pts[i + 1] - spr.halfCss, spr.cssSize, spr.cssSize);
        }
      }

      if (isStarry) {
        drawStarSparkles(ctx, t, smoothPointer, width, height);
      }
    }

    function tick(ts) {
      rafId = 0;
      if (!inView || document.hidden || reducedMotion || covered) return;

      const isPointerIdle = !pointer.active && smoothPointer.strength < 0.005;
      const minInterval = isPointerIdle ? 33 : 0;
      if (minInterval > 0 && lastRenderTs && ts - lastRenderTs < minInterval) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
      lastTs = ts;
      lastRenderTs = ts;
      time += dt;

      if (hasReveal) {
        const posLerp = 1 - Math.exp(-dt * 14);
        const strLerp = 1 - Math.exp(-dt * 10);
        smoothPointer.x += (pointer.x - smoothPointer.x) * posLerp;
        smoothPointer.y += (pointer.y - smoothPointer.y) * posLerp;
        smoothPointer.strength += ((pointer.active ? 1 : 0) - smoothPointer.strength) * strLerp;
        syncRevealVars();
      }

      renderFrame(time);
      rafId = window.requestAnimationFrame(tick);
    }

    function start() {
      if (reducedMotion || rafId || !inView || document.hidden || covered) return;
      lastTs = 0;
      lastRenderTs = 0;
      rafId = window.requestAnimationFrame(tick);
    }

    function stop() {
      if (!rafId) return;
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }

    host.addEventListener('curtain-visibility', (e) => {
      covered = Boolean(e && e.detail && e.detail.covered);
      if (covered) stop();
      else start();
    });

    if ('ResizeObserver' in window) {
      new ResizeObserver(resize).observe(host);
    } else {
      window.addEventListener('resize', resize);
    }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(
        (entries) => {
          inView = Boolean(entries[0] && entries[0].isIntersecting);
          if (inView) start();
          else stop();
        },
        { threshold: 0.01 }
      ).observe(host);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stop();
      else start();
    });

    function updatePointer(e, activate) {
      const rect = host.getBoundingClientRect();
      pointer.x = clamp01((e.clientX - rect.left) / Math.max(1, rect.width));
      pointer.y = clamp01((e.clientY - rect.top) / Math.max(1, rect.height));
      if (activate && !pointer.active && smoothPointer.strength < 0.02) {
        smoothPointer.x = pointer.x;
        smoothPointer.y = pointer.y;
      }
      pointer.active = activate;
      if (reducedMotion && hasReveal) {
        smoothPointer.x = pointer.x;
        smoothPointer.y = pointer.y;
        smoothPointer.strength = activate ? 1 : 0;
        syncRevealVars();
        renderFrame(time);
      }
    }

    if (window.matchMedia('(pointer: fine)').matches || hasReveal) {
      host.addEventListener('pointermove', (e) => updatePointer(e, true), { passive: true });
      host.addEventListener('pointerdown', (e) => updatePointer(e, true), { passive: true });
      host.addEventListener('pointerleave', () => {
        pointer.active = false;
        if (reducedMotion && hasReveal) {
          smoothPointer.strength = 0;
          syncRevealVars();
          renderFrame(time);
        }
      });
      host.addEventListener('pointercancel', () => {
        pointer.active = false;
      });
    }

    resize();
    if (!reducedMotion) start();
  }

  function initHeroWave() {
    document.querySelectorAll('[data-hero-wave]').forEach(mountHeroWave);
  }

  document.addEventListener('DOMContentLoaded', initHeroWave);
})();
