// A chosen photo before it's sent (design §14), shown from the browser's own copy of the file: a
// blob: URL made when the picture is drawn and let go when it goes (React 19's ref cleanup), so
// up to 4 large photos aren't held after they're removed or sent.
export function PhotoThumbnail({ file, alt }: { file: File; alt: string }) {
  return (
    <img
      ref={(img) => {
        if (!img) return;
        const url = URL.createObjectURL(file);
        img.src = url;
        return () => {
          URL.revokeObjectURL(url);
        };
      }}
      alt={alt}
      className="aspect-square w-full rounded-control bg-secondary object-cover"
    />
  );
}
