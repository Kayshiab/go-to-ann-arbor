export async function makePostcardPng(stamps) {
  await Promise.all(stamps.map(({ image }) => image.decode()));
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 800;
  const ctx = canvas.getContext('2d');
  const ink = '#432c25';
  const edge = 72;

  ctx.fillStyle = '#f8eacc';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#946644';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, canvas.width - 56, canvas.height - 56);
  ctx.fillStyle = ink;
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('MURAL DETECTIVE', edge, 124);
  ctx.font = 'bold 68px Georgia, serif';
  ctx.fillText('Postcard from Ann Arbor', edge, 207);

  const gap = 20;
  const width = (canvas.width - edge * 2 - gap * (stamps.length - 1)) / stamps.length;
  const top = 272;
  const height = 330;
  const inset = 14;
  const photoWidth = width - inset * 2;
  const photoHeight = 205;
  stamps.forEach(({ image, mural }, index) => {
    const x = edge + index * (width + gap);
    ctx.fillStyle = '#fff5df';
    ctx.fillRect(x, top, width, height);
    ctx.save();
    ctx.setLineDash([2, 7]);
    ctx.lineCap = 'round';
    ctx.lineWidth = 3;
    ctx.strokeRect(x, top, width, height);
    ctx.restore();

    // Crop the original thumbnail around its center, like the stamps in the notebook.
    const scale = Math.max(photoWidth / image.naturalWidth, photoHeight / image.naturalHeight);
    const cropWidth = photoWidth / scale;
    const cropHeight = photoHeight / scale;
    ctx.drawImage(image, (image.naturalWidth - cropWidth) / 2, (image.naturalHeight - cropHeight) / 2,
      cropWidth, cropHeight, x + inset, top + inset, photoWidth, photoHeight);
    ctx.fillStyle = ink;
    ctx.font = 'bold 25px system-ui, sans-serif';
    ctx.fillText(mural.short, x + inset, top + 262, photoWidth);
    ctx.fillStyle = '#6a4b3c';
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText(mural.artist, x + inset, top + 294, photoWidth);
  });

  ctx.fillStyle = ink;
  ctx.font = '24px system-ui, sans-serif';
  ctx.fillText('Go To Ann Arbor', edge, 704);
  return new Promise((resolve, reject) => {
    canvas.toBlob((png) => {
      if (png) resolve(png);
      else reject(new Error('Could not encode the postcard as PNG'));
    }, 'image/png');
  });
}
