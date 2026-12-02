import type { ShadiaoEmotion, ShadiaoGenre } from './types.js';

export interface BearFacePresetMeta {
  id: string;
  emotion: ShadiaoEmotion;
  name: string;
  tags: string[];
  description: string;
  genres: ShadiaoGenre[];
  /** Trigger keywords in narration/dialogue for 0-token auto-face matching */
  cues: RegExp;
}

const ALL_GENRES: ShadiaoGenre[] = ['xianxia', 'xuanhuan', 'zombie', 'modern'];

/**
 * Single Source of Truth for all 36 distinct YPP-Safe Vector Bear/Panda Meme Faces
 * rendered by `engines/shadiao-bear/shadiao_faces.js` and indexed in `shadiao_vault/catalog.json`.
 */
export const BEAR_FACE_CATALOG: BearFacePresetMeta[] = [
  // ---- DEADPAN (4) ----
  {
    id: 'bear_deadpan_classic',
    emotion: 'deadpan',
    name: 'Mặt Gấu Đơ Khinh Đời (Kinh Điển)',
    tags: ['face', 'bear', 'deadpan', 'mat do', 'khinh doi', 'vo cam', 'chan doi', 'binh tinh'],
    description: 'Mặt gấu trúc vô cảm kinh điển, mày ngang nặng trĩu, ánh mắt thờ ơ khinh đời.',
    genres: ALL_GENRES,
    cues: /\b(mặt đơ|vô cảm|bình thản|thờ ơ|chẳng quan tâm|nhạt nhẽo)\b/i,
  },
  {
    id: 'bear_deadpan_sideeye',
    emotion: 'deadpan',
    name: 'Mặt Gấu Liếc Xéo Khinh Bỉ',
    tags: ['face', 'bear', 'deadpan', 'sideeye', 'liec xeo', 'khinh bi', 'nghi ngo', 'soi moi'],
    description: 'Mặt gấu liếc mắt sang góc cực gắt đầy khinh bỉ và nghi ngờ.',
    genres: ALL_GENRES,
    cues: /\b(liếc xéo|liếc mắt|khinh bỉ|nghi ngờ|ánh mắt kỳ dị|nhìn như kẻ ngốc)\b/i,
  },
  {
    id: 'bear_deadpan_stone',
    emotion: 'deadpan',
    name: 'Mặt Gấu Hóa Đá Nứt Vỡ',
    tags: ['face', 'bear', 'deadpan', 'stone', 'hoa da', 'dong bang', 'chet lang', 'nut vo'],
    description: 'Mặt gấu hóa đá xám ngắt với vết nứt vỡ toang trên mặt vì quá sốc/cạn lời.',
    genres: ALL_GENRES,
    cues: /\b(hóa đá|đứng hình|chết lặng|đóng băng|sững sờ|tượng đá)\b/i,
  },
  {
    id: 'bear_deadpan_unimpressed',
    emotion: 'deadpan',
    name: 'Mặt Gấu Mí Sụp Chán Nản',
    tags: ['face', 'bear', 'deadpan', 'unimpressed', 'chan nan', 'met moi', 'buon ngu', 'tham mat'],
    description: 'Mặt gấu thâm quầng mí sụp chán nản, ngán ngẩm hết thuốc chữa.',
    genres: ALL_GENRES,
    cues: /\b(chán nản|ngán ngẩm|mệt mỏi|thở dài|hết cứu|lười biếng)\b/i,
  },

  // ---- SMUG (4) ----
  {
    id: 'bear_smug_troll',
    emotion: 'smug',
    name: 'Mặt Gấu Lão Lục Cười Đểu',
    tags: ['face', 'bear', 'smug', 'troll', 'lao luc', 'cuoi deu', 'nhuong may', 'dac y'],
    description: 'Mặt gấu Lão Lục nhướng một bên mày, mắt híp liếc ngang, cười nhếch mép đắc ý.',
    genres: ALL_GENRES,
    cues: /\b(cười đểu|nhếch mép|đắc ý|lão lục|cà khịa|mỉa mai)\b/i,
  },
  {
    id: 'bear_smug_glasses',
    emotion: 'smug',
    name: 'Mặt Gấu Đẩy Kính Lóe Sáng Mưu Mô',
    tags: ['face', 'bear', 'smug', 'glasses', 'day kinh', 'muu mo', 'tinh toan', 'thong minh', 'anime'],
    description: 'Mặt gấu đeo kính trắng lóe ánh sáng chéo đậm chất mưu sĩ tính toán mọi đường đi nước bước.',
    genres: ['modern', 'zombie'],
    cues: /\b(tính toán|mưu mô|kế hoạch|nằm trong dự tính|thâm sâu|đẩy kính|trí tuệ|phân tích)\b/i,
  },
  {
    id: 'bear_smug_villain',
    emotion: 'smug',
    name: 'Mặt Gấu Phản Diện Cười Tà Ác',
    tags: ['face', 'bear', 'smug', 'villain', 'ta ac', 'phan dien', 'am hiem', 'cuoi gian'],
    description: 'Mặt gấu trùm bóng tối nửa mặt trên, con ngươi đỏ rực cùng nụ cười răng nhọn gian ác.',
    genres: ALL_GENRES,
    cues: /\b(tà ác|âm hiểm|cười gian|phản diện|nghiền nát|kết liễu|diệt trừ)\b/i,
  },
  {
    id: 'bear_smug_tongue',
    emotion: 'smug',
    name: 'Mặt Gấu Lè Lưỡi Trêu Tức',
    tags: ['face', 'bear', 'smug', 'tongue', 'le luoi', 'treu tuc', 'khieu khich', 'nhay mat'],
    description: 'Mặt gấu nháy mắt lè lưỡi trêu chọc khiêu khích đối thủ cực kỳ mất dạy.',
    genres: ALL_GENRES,
    cues: /\b(lè lưỡi|trêu tức|trêu chọc|khiêu khích|lêu lêu|cóc sợ)\b/i,
  },

  // ---- LAUGH (4) ----
  {
    id: 'bear_laugh_yaoming',
    emotion: 'laugh',
    name: 'Mặt Gấu Cười Ha Hả (Diêu Minh)',
    tags: ['face', 'bear', 'laugh', 'yaoming', 'cuoi ha ha', 'cuoi lon', 'hai huoc', 'khoai chi'],
    description: 'Mặt gấu cười híp mắt nhăn đuôi mắt, há miệng lộ răng ha hả kinh điển.',
    genres: ALL_GENRES,
    cues: /\b(cười ha ha|cười lớn|cười vang|phá lên cười|khoái chí)\b/i,
  },
  {
    id: 'bear_laugh_maniac',
    emotion: 'laugh',
    name: 'Mặt Gấu Cười Điên Dại Rách Mang Tai',
    tags: ['face', 'bear', 'laugh', 'maniac', 'cuoi dien', 'cuong loan', 'ba dao', 'mat kiem soat'],
    description: 'Mặt gấu mắt mở trừng điên dại, miệng ngoác cười cuồng loạn mất kiểm soát.',
    genres: ALL_GENRES,
    cues: /\b(cười điên|cuồng tiếu|phát điên|điên cuồng|ha ha ha ha)\b/i,
  },
  {
    id: 'bear_laugh_snicker',
    emotion: 'laugh',
    name: 'Mặt Gấu Cười Trộm Nhịn Cười',
    tags: ['face', 'bear', 'laugh', 'snicker', 'cuoi trom', 'nhin cuoi', 'mac cuoi', 'khuc khich'],
    description: 'Mặt gấu mắt cong hình trăng khuyết, má ửng hồng nhịn cười khúc khích.',
    genres: ALL_GENRES,
    cues: /\b(cười trộm|nhịn cười|khúc khích|cười thầm|buồn cười)\b/i,
  },
  {
    id: 'bear_laugh_tears',
    emotion: 'laugh',
    name: 'Mặt Gấu Cười Ra Nước Mắt',
    tags: ['face', 'bear', 'laugh', 'tears', 'cuoi ra nuoc mat', 'cuoi sac sua', 'cuoi lan lon'],
    description: 'Mặt gấu cười sặc sụa đến bắn cả hai giọt nước mắt vui sướng sang hai bên.',
    genres: ALL_GENRES,
    cues: /\b(cười ra nước mắt|cười sặc|cười bể bụng|cười bò)\b/i,
  },

  // ---- SHOCK (4) ----
  {
    id: 'bear_shock_jawdrop',
    emotion: 'shock',
    name: 'Mặt Gấu Rớt Hàm Kinh Hoàng',
    tags: ['face', 'bear', 'shock', 'jawdrop', 'rot ham', 'kinh ngac', 'ngo ngang', 'soc nang'],
    description: 'Mặt gấu mắt trợn tròn có vòng xoáy sốc, đồng tử bé xíu, há hốc rớt hàm.',
    genres: ALL_GENRES,
    cues: /\b(rớt hàm|há hốc|kinh ngạc|sốc nặng|không thể tin|sao có thể)\b/i,
  },
  {
    id: 'bear_shock_soul_out',
    emotion: 'shock',
    name: 'Mặt Gấu Hồn Lìa Khỏi Xác',
    tags: ['face', 'bear', 'shock', 'soul', 'hon lia khoi xac', 'xuat hon', 'ngat xiu', 'bay mau'],
    description: 'Mặt gấu mắt trắng dã vô hồn với bóng ma linh hồn nhỏ bay vút ra khỏi miệng.',
    genres: ALL_GENRES,
    cues: /\b(hồn lìa|xuất hồn|bay màu|tắt thở|ngất xỉu|hết hồn|tới công chuyện)\b/i,
  },
  {
    id: 'bear_shock_spit_blood',
    emotion: 'shock',
    name: 'Mặt Gấu Hộc Máu Phun Huyết',
    tags: ['face', 'bear', 'shock', 'spit blood', 'hoc mau', 'phun mau', 'trong thuong', 'noi thuong'],
    description: 'Mặt gấu trợn mắt đau đớn phun một ngụm máu đỏ tươi chuẩn phim tu tiên/hài.',
    genres: ALL_GENRES,
    cues: /\b(phun máu|hộc máu|trọng thương|nội thương|ọc máu|vỡ mật)\b/i,
  },
  {
    id: 'bear_shock_spiral',
    emotion: 'shock',
    name: 'Mặt Gấu Mắt Xoáy Ốc Lú Lẫn',
    tags: ['face', 'bear', 'shock', 'spiral', 'xoay oc', 'chong mat', 'lu lan', 'loan nao'],
    description: 'Mặt gấu hai mắt xoáy ốc chóng mặt quay cuồng vì quá rối não.',
    genres: ALL_GENRES,
    cues: /\b(chóng mặt|xoáy ốc|lú lẫn|loạn não|quay cuồng|không hiểu gì)\b/i,
  },

  // ---- ANGRY (4) ----
  {
    id: 'bear_angry_vein',
    emotion: 'angry',
    name: 'Mặt Gấu Nổi Gân Máu Nghiến Răng',
    tags: ['face', 'bear', 'angry', 'vein', 'noi gan', 'gian du', 'nghien rang', 'tuc dien'],
    description: 'Mặt gấu mày chữ V sắc lẹm, trán nổi gân đỏ chữ thập, nghiến răng kèn kẹt.',
    genres: ALL_GENRES,
    cues: /\b(nổi gân|nghiến răng|tức giận|phẫn nộ|láo xược|hỗn xược)\b/i,
  },
  {
    id: 'bear_angry_fire',
    emotion: 'angry',
    name: 'Mặt Gấu Mắt Bốc Hỏa Thiêu Đốt',
    tags: ['face', 'bear', 'angry', 'fire', 'boc hoa', 'mat lua', 'soi mau', 'cuong no'],
    description: 'Mặt gấu hai mắt rực lửa cam vàng cháy hừng hực, miệng gầm thét giận sôi máu.',
    genres: ALL_GENRES,
    cues: /\b(bốc hỏa|sôi máu|nổi lửa|cuồng nộ|giết sạch|đốt cháy)\b/i,
  },
  {
    id: 'bear_angry_dark_aura',
    emotion: 'angry',
    name: 'Mặt Gấu Hắc Hóa Sát Khí Đỏ Rực',
    tags: ['face', 'bear', 'angry', 'dark aura', 'hac hoa', 'sat khi', 'mat do', 'uy ap'],
    description: 'Mặt gấu phủ bóng đen nửa trên trán, hai tia mắt đỏ rực tỏa sát khí bức người.',
    genres: ALL_GENRES,
    cues: /\b(hắc hóa|sát khí|sát ý|uy áp|tìm chết|muốn chết|lạnh lẽo)\b/i,
  },
  {
    id: 'bear_angry_nose_steam',
    emotion: 'angry',
    name: 'Mặt Gấu Phì Khói Mũi Cay Cú',
    tags: ['face', 'bear', 'angry', 'steam', 'khoi mui', 'cay cu', 'tuc xi khoi', 'ham huc'],
    description: 'Mặt gấu cay cú tức xì khói với hai làn hơi trắng phun mạnh từ lỗ mũi.',
    genres: ALL_GENRES,
    cues: /\b(xì khói|cay cú|hậm hực|tức nổ phổi|tức tối)\b/i,
  },

  // ---- FEAR (4) ----
  {
    id: 'bear_fear_pale',
    emotion: 'fear',
    name: 'Mặt Gấu Sợ Xanh Mặt Tái Mét',
    tags: ['face', 'bear', 'fear', 'pale', 'xanh mat', 'tai met', 'run ray', 'so hai'],
    description: 'Mặt gấu trán phủ vạch u ám xanh tím, mắt run lẩy bẩy, răng đập lập cập.',
    genres: ALL_GENRES,
    cues: /\b(xanh mặt|tái mét|run rẩy|lẩy bẩy|sợ hãi|rùng mình)\b/i,
  },
  {
    id: 'bear_fear_scream',
    emotion: 'fear',
    name: 'Mặt Gấu Hét Thất Thanh Kinh Dị',
    tags: ['face', 'bear', 'fear', 'scream', 'het that thanh', 'hoang loan', 'kinh hai', 'cuu mang'],
    description: 'Mặt gấu hét toáng kinh dị, mồ hôi bắn tung tóe, miệng há cực đại hoảng loạn.',
    genres: ALL_GENRES,
    cues: /\b(hét lên|thất thanh|cứu mạng|hoảng loạn|chạy mau|kinh khủng)\b/i,
  },
  {
    id: 'bear_fear_cringe',
    emotion: 'fear',
    name: 'Mặt Gấu Nhăn Nhó Né Đòn',
    tags: ['face', 'bear', 'fear', 'cringe', 'nhan nho', 'ne don', 'dau don', 'so don'],
    description: 'Mặt gấu nhắm tịt một bên mắt, miệng méo xệch nhăn nhó chịu trận.',
    genres: ALL_GENRES,
    cues: /\b(nhăn nhó|méo mặt|chịu trận|né đòn|đau điếng|tha mạng)\b/i,
  },
  {
    id: 'bear_fear_dizzy_ko',
    emotion: 'fear',
    name: 'Mặt Gấu Bị Đánh K.O Mắt Chữ X',
    tags: ['face', 'bear', 'fear', 'ko', 'mat chu x', 'bat tinh', 'an don', 'guc nga'],
    description: 'Mặt gấu gục ngã K.O với hai mắt chữ X to đùng và lưỡi thè sang một bên.',
    genres: ALL_GENRES,
    cues: /\b(bất tỉnh|gục ngã|ăn đòn|đo ván|k\.o|ngã sấp mặt|bay văng)\b/i,
  },

  // ---- CRY (4) ----
  {
    id: 'bear_cry_waterfall',
    emotion: 'cry',
    name: 'Mặt Gấu Khóc Như Thác Đổ',
    tags: ['face', 'bear', 'cry', 'waterfall', 'khoc thac do', 'khoc rong', 'oa oa', 'tham thuong'],
    description: 'Mặt gấu nhắm mắt > < tuôn hai dòng thác nước mắt xanh ròng rã xuống tận cằm.',
    genres: ALL_GENRES,
    cues: /\b(khóc ròng|khóc như mưa|thác đổ|òa khóc|khóc thét)\b/i,
  },
  {
    id: 'bear_cry_pout',
    emotion: 'cry',
    name: 'Mặt Gấu Mếu Máo Rưng Rưng Tủi Thân',
    tags: ['face', 'bear', 'cry', 'pout', 'meu mao', 'tui than', 'rung rung', 'dang thuong'],
    description: 'Mặt gấu đôi mắt đọng nước long lanh đáng thương cùng bờ môi mếu run rẩy.',
    genres: ALL_GENRES,
    cues: /\b(mếu máo|tủi thân|rưng rưng|đáng thương|oan ức|ấm ức)\b/i,
  },
  {
    id: 'bear_cry_ugly',
    emotion: 'cry',
    name: 'Mặt Gấu Khóc Ăn Vạ Chảy Nước Mũi',
    tags: ['face', 'bear', 'cry', 'ugly', 'an va', 'nuoc mui', 'khoc loc', 'tham hai'],
    description: 'Mặt gấu khóc lóc ăn vạ siêu xấu xí, mặt nhăn dúm dó kèm dòng nước mũi thò lò.',
    genres: ALL_GENRES,
    cues: /\b(ăn vạ|nước mũi|khóc lóc|van xin|tha cho tôi|thảm hại)\b/i,
  },
  {
    id: 'bear_cry_blood_tears',
    emotion: 'cry',
    name: 'Mặt Gấu Khóc Ra Máu Tuyệt Vọng',
    tags: ['face', 'bear', 'cry', 'blood tears', 'khoc ra mau', 'tuyet vong', 'bi thuong', 'huyet le'],
    description: 'Mặt gấu mắt trũng sâu chảy hai hàng huyết lệ đỏ rực đầy bi tráng hoặc tấu hài cực độ.',
    genres: ALL_GENRES,
    cues: /\b(huyết lệ|khóc ra máu|tuyệt vọng|đau thấu tim|mất hết)\b/i,
  },

  // ---- SWEAT (4) ----
  {
    id: 'bear_sweat_cringe',
    emotion: 'sweat',
    name: 'Mặt Gấu Cạn Lời Đổ Mồ Hôi Hột',
    tags: ['face', 'bear', 'sweat', 'cringe', 'can loi', 'mo hoi', 'bo tay', 'ngan ngam'],
    description: 'Mặt gấu lông mày xụ xuống, giọt mồ hôi xanh to đùng bên thái dương, miệng méo cạn lời.',
    genres: ALL_GENRES,
    cues: /\b(cạn lời|bó tay|đổ mồ hôi|hết nói nổi|quỳ luôn)\b/i,
  },
  {
    id: 'bear_sweat_awkward',
    emotion: 'sweat',
    name: 'Mặt Gấu Cười Gượng Quê Độ',
    tags: ['face', 'bear', 'sweat', 'awkward', 'cuoi guong', 'que do', 'ngai ngung', 'lo lang'],
    description: 'Mặt gấu cười gượng gạo cứng đờ, nhiều giọt mồ hôi nhỏ vã ra vì quá quê độ.',
    genres: ALL_GENRES,
    cues: /\b(cười gượng|quê độ|ngượng ngùng|khó xử|lúng túng|bị phát hiện)\b/i,
  },
  {
    id: 'bear_sweat_blush',
    emotion: 'sweat',
    name: 'Mặt Gấu Đỏ Mặt Xấu Hổ Ngại Ngùng',
    tags: ['face', 'bear', 'sweat', 'blush', 'do mat', 'xau ho', 'ngai', 'e then'],
    description: 'Mặt gấu hai má ửng hồng vạch chéo xấu hổ, mắt liếc e thẹn và miệng nhỏ dễ thương.',
    genres: ALL_GENRES,
    cues: /\b(đỏ mặt|xấu hổ|ngại ngùng|e thẹn|thẹn thùng)\b/i,
  },
  {
    id: 'bear_sweat_sleepy',
    emotion: 'sweat',
    name: 'Mặt Gấu Ngủ Gật Bong Bóng Mũi',
    tags: ['face', 'bear', 'sweat', 'sleepy', 'ngu gat', 'bong bong mui', 'chay dai', 'buon ngu'],
    description: 'Mặt gấu nhắm tịt mắt ngủ ngon lành với bong bóng mũi phập phồng siêu lầy.',
    genres: ALL_GENRES,
    cues: /\b(ngủ gật|buồn ngủ|ngủ say|ngáy|nằm ườn|lười chảy thây)\b/i,
  },

  // ---- COOL (4) ----
  {
    id: 'bear_cool_shades',
    emotion: 'cool',
    name: 'Mặt Gấu Kính Râm Bá Đạo',
    tags: ['face', 'bear', 'cool', 'shades', 'kinh ram', 'ba dao', 'ngau loi', 'dai lao'],
    description: 'Mặt gấu đeo kính râm đen Deal-With-It hai vệt sáng trắng siêu ngầu đại lão.',
    genres: ['modern', 'zombie'],
    cues: /\b(ngầu|bá đạo|đại lão|đỉnh cao|đeo kính|chất chơi|vô địch)\b/i,
  },
  {
    id: 'bear_cool_starry',
    emotion: 'cool',
    name: 'Mặt Gấu Mắt Sao Lấp Lánh Ngưỡng Mộ',
    tags: ['face', 'bear', 'cool', 'starry', 'mat sao', 'nguong mo', 'hao hung', 'than tuong'],
    description: 'Mặt gấu hai mắt biến thành ngôi sao vàng 4 cánh lấp lánh đầy ngưỡng mộ hào hứng.',
    genres: ALL_GENRES,
    cues: /\b(ngưỡng mộ|lấp lánh|tuyệt vời|hào hứng|thần tượng|đột phá|thần khí|bảo vật)\b/i,
  },
  {
    id: 'bear_cool_money',
    emotion: 'cool',
    name: 'Mặt Gấu Mắt Tiền Vàng Tham Lam',
    tags: ['face', 'bear', 'cool', 'money', 'mat tien', 'tham lam', 'linh thach', 'giau to'],
    description: 'Mặt gấu hai mắt hiện ký hiệu tiền vàng $ sáng rực và chảy dãi thèm thuồng tài bảo.',
    genres: ['modern', 'zombie'],
    cues: /\b(tiền vàng|tỷ phú|phát tài|kiếm tiền|tiền mặt)\b/i,
  },
  {
    id: 'bear_cool_heart',
    emotion: 'cool',
    name: 'Mặt Gấu Mắt Trái Tim Si Tình',
    tags: ['face', 'bear', 'cool', 'heart', 'trai tim', 'si tinh', 'me man', 'yeu thich'],
    description: 'Mặt gấu hai mắt biến thành trái tim đỏ rực, má hồng mơ màng si tình.',
    genres: ALL_GENRES,
    cues: /\b(si tình|mê mẩn|xinh đẹp|mỹ nữ|trái tim|phải lòng|tiên nữ|thích quá)\b/i,
  },
];

const COMBAT_BLOCKED_COMIC_FACES = new Set(['bear_cool_money', 'bear_cool_heart', 'bear_sweat_sleepy']);
const HISTORICAL_GENRES = new Set<ShadiaoGenre>(['xianxia', 'xuanhuan']);
const MODERN_ONLY_FACES = new Set(['bear_smug_glasses', 'bear_cool_shades', 'bear_cool_money']);

export function matchBearFacePresetFromText(
  text: string,
  fallbackEmotion: ShadiaoEmotion,
  opts?: { isCombat?: boolean; action?: string; genre?: ShadiaoGenre },
): BearFacePresetMeta | null {
  if (!text) return null;
  const allowPreset = (f: BearFacePresetMeta): boolean => {
    if (opts?.isCombat && COMBAT_BLOCKED_COMIC_FACES.has(f.id)) return false;
    if (opts?.genre && HISTORICAL_GENRES.has(opts.genre) && MODERN_ONLY_FACES.has(f.id)) return false;
    if (f.id === 'bear_fear_dizzy_ko' && opts?.action && opts.action !== 'hit') return false;
    return true;
  };
  // Strict emotion-family match ONLY (never cross-override e.g. angry/deadpan into money-eyes!)
  const sameEmo = BEAR_FACE_CATALOG.find((f) => f.emotion === fallbackEmotion && allowPreset(f) && f.cues.test(text));
  return sameEmo ?? null;
}
