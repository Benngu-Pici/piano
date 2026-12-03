import type { Song } from './schemas';

/**
 * 3 bài mẫu để tập đệm. LỜI MẪU TỰ VIẾT cho PianoEar — không phải lời bài hát có thật,
 * chỉ dùng làm chỗ đặt hợp âm. Người dùng tự thêm bài thật của mình trong Kho bài.
 */
export const songs: readonly Song[] = [
  {
    id: 'mau-chieu-pho-nho',
    title: 'Chiều phố nhỏ (lời mẫu)',
    key: 'C',
    tempo: 72,
    timeSignature: '4/4',
    patternId: 'ballad-rai',
    progressionIds: ['p-1-5-6-4', 'p-4-5-3-6', 'p-4-4m-1'],
    sampleLyrics: true,
    chordpro: `{title: Chiều phố nhỏ (lời mẫu)}
{key: C}
{tempo: 72}
{time: 4/4}
{comment: Lời mẫu tự viết để tập đệm — phiên khúc 1–5–6–4, điệp khúc 4–5–3–6, kết 4–4m–1}

{start_of_verse: Phiên khúc}
[C]Chiều nay phố nhỏ [G]mưa giăng thật khẽ
[Am]Tách trà còn ấm [F]bên ô cửa quen
[C]Bước chân ai đó [G]qua hiên vội vã
[Am]Để lại câu hát [F]vương trên lối [G]mềm
{end_of_verse}

{start_of_chorus: Điệp khúc}
[F]Hát lên [G]đi, cho [Em]mưa thôi [Am]buồn
[F]Hát lên [G]đi, cho [Em]phố thêm [Am]gần
[F]Một câu [G]ca nhỏ [Em]trong đêm [Am]nay
[F]Ru ta [Fm]yên giấc [C]thôi
{end_of_chorus}
`,
  },
  {
    id: 'mau-mua-dong-nam-ay',
    title: 'Mùa đông năm ấy (lời mẫu)',
    key: 'G',
    tempo: 66,
    timeSignature: '4/4',
    patternId: 'ballad-rai',
    progressionIds: ['p-bass-down', 'p-6-4-1-5'],
    sampleLyrics: true,
    chordpro: `{title: Mùa đông năm ấy (lời mẫu)}
{key: G}
{tempo: 66}
{time: 4/4}
{comment: Lời mẫu tự viết để tập đệm — phiên khúc bass chạy xuống, điệp khúc 6–4–1–5}

{start_of_verse: Phiên khúc}
[G]Gió đông [D/F#]về trên [Em]con đường [Em/D]cũ
[C]Lá vàng [G/B]rơi bên [Am]thềm nhà [D]xưa
[G]Ta ngồi [D/F#]đếm từng [Em]ngôi sao [Em/D]nhỏ
[C]Nhớ một [G/B]người chưa [Am]kịp nói [D]chào
{end_of_verse}

{start_of_chorus: Điệp khúc}
[Em]Mùa đông [C]ơi, đừng [G]trôi qua [D]vội
[Em]Để tim [C]này còn [G]ấm thêm [D]thôi
[Em]Mùa đông [C]ơi, ngày [G]mai nắng [D]mới
[C]Ta lại [D]cười như [G]chưa từng xa
{end_of_chorus}
`,
  },
  {
    id: 'mau-ben-song-que',
    title: 'Bến sông quê (lời mẫu)',
    key: 'F',
    tempo: 60,
    timeSignature: '12/8',
    patternId: 'slow-rock-12-8',
    progressionIds: ['p-1-6-4-5', 'p-37-6', 'p-1-17-4', 'p-4-4m-1'],
    sampleLyrics: true,
    chordpro: `{title: Bến sông quê (lời mẫu)}
{key: F}
{tempo: 60}
{time: 12/8}
{comment: Lời mẫu tự viết để tập đệm slow rock — 1–6–4–5, III7→6, I–I7–IV, IV–iv–I}

{start_of_verse: Phiên khúc}
[F]Con sông lặng [Dm]trôi qua bến [Bb]đò chiều [C]nay
[F]Con thuyền nhỏ [Dm]chở theo những [Bb]vạt mây [C]bay
[F]Hàng tre xanh [Dm]nghiêng nghe gió [Bb]kể chuyện [C]xưa
[F]Ai đứng đợi [Dm]bên hiên vắng [Bb]giữa cơn [C]mưa
{end_of_verse}

{start_of_chorus: Điệp khúc}
[F]Hẹn nhau [A7]khi mùa [Dm]gặt về [Dm]đồng
[F]Hẹn nhau [F7]khi nước [Bb]đầy bến [Bb]sông
[Bb]Dù xa [Bbm]cách mấy vẫn [F]mong
{end_of_chorus}
`,
  },
];
