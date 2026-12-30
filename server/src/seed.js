// The videos the website starts with. Used once, when the database is empty.
const v = (name, type = 'video') => ({ type, local: name + (type === 'video' ? '.mp4' : '.jpg') });
const pair = (title, k) => ({ title, before: v(k + '_before'), after: v(k + '_after'), full: v(k + '_full'), beforeCover: v(k + '_before', 'image'), cover: v(k + '_after', 'image') });
const one = (title, full, cover) => ({ title, full: v(full), cover: v(cover, 'image') });

export const items = {
  ugc: [pair('Shreyansh Motors', 'shreyansh'), pair('Rowdy Cafe', 'rowdy'), one('Mahindra UDO', 'mahindra_full', 'mahindra'), one('Hormones and protein', 'protein_reel_full', 'protein_reel'), pair('Lupungutu', 'lupungutu')],
  cinematic: [one('Ganga Aarti', 'aarti_full', 'aarti'), one('Dance film', 'dance_full', 'dance')],
  vlogs: [
    { title: 'Sikkim Trip Begins! Ranchi to Gangtok, Episode 1', youtube: 'btyCc1VY7JQ' },
    { title: 'One Last Day in Sikkim, Sikkim Diaries EP 04', youtube: 'agH5KCa_yjs' },
    { title: 'Varanasi, a cinematic journey through Shiv ki Nagri', youtube: '7_oBxCq2rNM' },
  ],
  educational: [{ title: 'Protein for women, with Dr. Dishika', youtube: 'lG0Bw3EUDKk' }],
};

export const settings = {
  heroLine: 'Video editor who turns raw footage into stories.',
  bio: 'I’m a video editor who loves transforming raw footage into engaging visual experiences. I edit UGC promos, cinematic reels, YouTube vlogs and educational videos.\n\nI focus on bringing every frame together to tell a compelling story.\n\nI’m hands-on with **Premiere Pro**, **CapCut** and **After Effects**, and I also work with AI tools like **Claude Opus 5.6**.',
  email: 'aayush.kunal21@gmail.com', whatsapp: '', instagram: '',
  showreel: { type: 'video', local: 'showreel.mp4', duration: 34.6 }, showreelCover: v('showreel', 'image'),
};
