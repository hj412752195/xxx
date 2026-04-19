import fs from 'fs';
import path from 'path';
import https from 'https';

const dir = path.join(process.cwd(), 'public', 'images', 'products');
if (!fs.existsSync(dir)) {
  fs.mkdirSync(dir, { recursive: true });
}

const images = [
  'https://picsum.photos/seed/p1/800/600',
  'https://picsum.photos/seed/p2/800/600',
  'https://picsum.photos/seed/p3/800/600',
  'https://picsum.photos/seed/p4/800/600',
  'https://picsum.photos/seed/p5/800/600',
  'https://picsum.photos/seed/p6/800/600',
  'https://picsum.photos/seed/p7/800/600',
  'https://picsum.photos/seed/p8/800/600',
  'https://picsum.photos/seed/p9/800/600',
  'https://picsum.photos/seed/p10/800/600',
  'https://picsum.photos/seed/p11/800/600',
  'https://picsum.photos/seed/p12/800/600',
];

const download = (url: string, dest: string) => {
  return new Promise<void>((resolve, reject) => {
    https.get(url, (response) => {
      if (response.statusCode === 302 && response.headers.location) {
        https.get(response.headers.location, (res) => {
          const file = fs.createWriteStream(dest);
          res.pipe(file);
          file.on('finish', () => {
            file.close();
            resolve();
          });
        }).on('error', reject);
      } else {
        const file = fs.createWriteStream(dest);
        response.pipe(file);
        file.on('finish', () => {
          file.close();
          resolve();
        });
      }
    }).on('error', reject);
  });
};

async function run() {
  for (let i = 0; i < images.length; i++) {
    const dest = path.join(dir, `p${i + 1}.jpg`);
    console.log(`Downloading ${images[i]} to ${dest}`);
    await download(images[i], dest);
  }
  console.log('Done');
}

run();
