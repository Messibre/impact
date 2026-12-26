/** Length of a sound or video file, or null when this browser cannot tell. */
export function mediaSeconds(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const element = document.createElement(file.type.startsWith("video/") ? "video" : "audio");
    const finish = (value: number | null) => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      element.removeAttribute("src");
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), 4000);
    element.preload = "metadata";
    element.onerror = () => finish(null);
    element.onloadedmetadata = () => {
      if (Number.isFinite(element.duration)) return finish(element.duration);
      // Browser recordings have no length in the header. Jumping to the end reveals it.
      element.ondurationchange = () => Number.isFinite(element.duration) && finish(element.duration);
      element.currentTime = 1e9;
    };
    element.src = url;
  });
}
