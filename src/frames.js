export function frameSequence(count, pingPong = true) {
  const forward = Array.from({ length: count }, (_, index) => index);
  return pingPong && count > 2
    ? [...forward, ...forward.slice(1, -1).reverse()]
    : forward;
}

export function canvasSize(firstFrame, aspect) {
  if (!firstFrame) return { width: 1200, height: 800 };
  const rotated = Math.abs(firstFrame.rotation % 180) === 90;
  const width = rotated ? firstFrame.image.height : firstFrame.image.width;
  const height = rotated ? firstFrame.image.width : firstFrame.image.height;
  const ratio = aspect === 'original' ? width / height : Number(aspect);
  return ratio >= 1
    ? { width: 1200, height: Math.round(1200 / ratio) }
    : { width: Math.round(1200 * ratio), height: 1200 };
}

export function drawFrame(context, frame, width, height, alpha = 1) {
  if (!frame) return;
  const { image, rotation, scale, x, y } = frame;
  const sideways = Math.abs(rotation % 180) === 90;
  const fit = Math.max(width / (sideways ? image.height : image.width), height / (sideways ? image.width : image.height));
  context.save();
  context.globalAlpha = alpha;
  context.translate(width / 2 + x * width / 1200, height / 2 + y * width / 1200);
  context.rotate(rotation * Math.PI / 180);
  context.scale(fit * scale, fit * scale);
  context.drawImage(image, -image.width / 2, -image.height / 2);
  context.restore();
}

export function renderFrame(context, frame, width, height) {
  context.fillStyle = '#161a19';
  context.fillRect(0, 0, width, height);
  drawFrame(context, frame, width, height);
}

export function exportSize(size, maxDimension) {
  const ratio = Math.min(1, maxDimension / Math.max(size.width, size.height));
  return { width: Math.round(size.width * ratio), height: Math.round(size.height * ratio) };
}

export const fullCrop = { x: 0, y: 0, width: 1, height: 1 };

export function croppedSize(size, crop) {
  return { width: Math.max(1, Math.round(size.width * crop.width)), height: Math.max(1, Math.round(size.height * crop.height)) };
}

export function renderCroppedFrame(context, frame, width, height, size, crop) {
  context.save();
  context.beginPath();
  context.rect(0, 0, width, height);
  context.clip();
  context.scale(width / (size.width * crop.width), height / (size.height * crop.height));
  context.translate(-size.width * crop.x, -size.height * crop.y);
  renderFrame(context, frame, size.width, size.height);
  context.restore();
}
