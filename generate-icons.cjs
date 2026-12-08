const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

async function buildIcons() {
  const iconPath = path.join('public', 'icon.svg');
  if (!fs.existsSync(iconPath)) {
    throw new Error(`Missing required source icon: ${iconPath}`);
  }
  const svgBuffer = fs.readFileSync(iconPath);

  // 192x192
  await sharp(svgBuffer)
    .resize(192, 192)
    .png()
    .toFile('public/pwa-192x192.png');

  // 512x512
  await sharp(svgBuffer)
    .resize(512, 512)
    .png()
    .toFile('public/pwa-512x512.png');

  // Maskable 512x512 (with 10% padding for safe zone)
  await sharp(svgBuffer)
    .resize(410, 410)
    .extend({
      top: 51,
      bottom: 51,
      left: 51,
      right: 51,
      background: '#0A0C10'
    })
    .png()
    .toFile('public/pwa-maskable-512x512.png');

  // Apple touch icon 180x180
  await sharp(svgBuffer)
    .resize(180, 180)
    .png()
    .toFile('public/apple-touch-icon.png');

  console.log('Successfully generated all PWA icons!');

  // Android launcher & splash assets (if Capacitor android/ exists)
  const androidResDir = path.join('android', 'app', 'src', 'main', 'res');
  if (fs.existsSync(androidResDir)) {
    const densities = [
      { name: 'mdpi', icon: 48, fg: 108 },
      { name: 'hdpi', icon: 72, fg: 162 },
      { name: 'xhdpi', icon: 96, fg: 216 },
      { name: 'xxhdpi', icon: 144, fg: 324 },
      { name: 'xxxhdpi', icon: 192, fg: 432 },
    ];

    for (const d of densities) {
      const dir = path.join(androidResDir, `mipmap-${d.name}`);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

      // Square launcher icon
      await sharp(svgBuffer)
        .resize(d.icon, d.icon)
        .png()
        .toFile(path.join(dir, 'ic_launcher.png'));

      // Round launcher icon with circular mask
      const circleMask = Buffer.from(
        `<svg width="${d.icon}" height="${d.icon}"><circle cx="${d.icon / 2}" cy="${d.icon / 2}" r="${d.icon / 2}" fill="#fff"/></svg>`
      );
      await sharp(svgBuffer)
        .resize(d.icon, d.icon)
        .composite([{ input: circleMask, blend: 'dest-in' }])
        .png()
        .toFile(path.join(dir, 'ic_launcher_round.png'));

      // Adaptive foreground icon with safe-zone padding (66% inner logo on transparent canvas)
      const inner = Math.round(d.fg * 0.66);
      const pad = Math.floor((d.fg - inner) / 2);
      const padRight = d.fg - inner - pad;
      await sharp(svgBuffer)
        .resize(inner, inner)
        .extend({
          top: pad,
          bottom: padRight,
          left: pad,
          right: padRight,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .png()
        .toFile(path.join(dir, 'ic_launcher_foreground.png'));
    }

    // Replace default white Capacitor splash screens with #0A0C10 dark splash + centered icon
    const entries = fs.readdirSync(androidResDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory() || !entry.name.startsWith('drawable')) continue;
      const splashPath = path.join(androidResDir, entry.name, 'splash.png');
      if (!fs.existsSync(splashPath)) continue;

      const meta = await sharp(splashPath).metadata();
      const w = Math.max(64, meta.width || 480);
      const h = Math.max(64, meta.height || 320);
      const logoSize = Math.max(16, Math.round(Math.min(w, h) * 0.36));
      const logoPng = await sharp(svgBuffer).resize(logoSize, logoSize).png().toBuffer();

      const outBuffer = await sharp({
        create: {
          width: w,
          height: h,
          channels: 4,
          background: '#0A0C10',
        },
      })
        .composite([{ input: logoPng, gravity: 'center' }])
        .png()
        .toBuffer();

      fs.writeFileSync(splashPath, outBuffer);
    }

    console.log('Successfully generated all Android launcher icons & dark splash screens!');
  }
}

buildIcons().catch(err => {
  console.error('Failed to generate icons:', err);
  process.exit(1);
});
