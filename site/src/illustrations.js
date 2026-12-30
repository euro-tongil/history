// The same three layouts appear in published responses and the offline pilot.
export const layouts = {
  gallery_block: { type: "GalleryBlockRecord", className: "gallery" },
  image_with_text_block: {
    type: "ImageWithTextBlockRecord",
    className: "beside",
  },
  banner_block: { type: "BannerBlockRecord", className: "banner" },
};

export function mediaBlocks(body) {
  return [...(body.blocks ?? []), ...(body.inlineBlocks ?? [])].flatMap(
    (block) => block.pictures ?? [block],
  );
}
