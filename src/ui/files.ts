// Saving and opening files: the backup, and your own songs and shows. Same approach as Habit-Quest: the share sheet where the browser
// offers it for files (iPhone: Save to Files), a plain download everywhere else.

/** Saves `text` as a file; false if the share sheet was closed without saving. */
export async function saveFile(name: string, text: string): Promise<boolean> {
  const file = new File([text], name, { type: 'application/json' });
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return false; // closed the share sheet
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return true;
}

/** Lets the user pick files; none if they cancel. Without `accept` any file can be picked. */
export function pickFiles(accept = '', multiple = false): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.addEventListener('change', () => resolve([...(input.files ?? [])]));
    input.addEventListener('cancel', () => resolve([]));
    input.click();
  });
}

/** Lets the user pick a file and returns its text, or undefined if they cancel. */
export async function openFile(accept = 'application/json,.json'): Promise<string | undefined> {
  const [file] = await pickFiles(accept);
  return file?.text().catch(() => undefined);
}

/** Whether this browser can play a file, and whether there is a picture in it. */
export function probe(file: File): Promise<{ plays: boolean; video: boolean }> {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    const url = URL.createObjectURL(file);
    const done = (plays: boolean) => {
      clearTimeout(timer);
      const video = v.videoWidth > 0 || (v.readyState === 0 && file.type.startsWith('video/'));
      // Stops reading the file before its address goes.
      v.onloadedmetadata = v.onerror = null;
      v.removeAttribute('src');
      v.load();
      URL.revokeObjectURL(url);
      resolve({ plays, video });
    };
    // iPhone may not open a file before it is played: then there is nothing against it yet.
    const timer = setTimeout(() => done(true), 4000);
    v.preload = 'metadata';
    v.onloadedmetadata = () => done(true);
    v.onerror = () => done(false);
    v.src = url;
  });
}
