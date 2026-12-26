// Files go straight to the private storage, so they need their own request.
export function putFile(url, file, contentType, onProgress) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', url);
    request.setRequestHeader('content-type', contentType);
    request.setRequestHeader('cache-control', 'private, max-age=0, no-store');
    request.upload.onprogress = event => { if (event.lengthComputable) onProgress?.(event.loaded / event.total); };
    request.onload = () => {
      if (request.status < 300) resolve();
      else reject(Object.assign(new Error(`The upload failed (${request.status}). Try again.`), { status: request.status }));
    };
    request.onerror = () => reject(new Error('The upload was interrupted. Try again.'));
    request.send(file);
  });
}
