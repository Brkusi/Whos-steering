const MAX_SIDE = 3000;

// Drawing the photo again also drops its hidden data, such as the location.
export async function shrinkPhoto(file) {
  let image;
  try {
    image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('This photo could not be opened. Choose a JPG or PNG photo.');
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const photo = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
  if (!photo) throw new Error('This photo could not be prepared. Choose another one.');
  return photo;
}
