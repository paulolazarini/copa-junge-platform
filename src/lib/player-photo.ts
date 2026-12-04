// O catálogo usado pela Pastola associa as fotos locais aos IDs estáveis dos atletas.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const photos = require("../../modules/cj7-player-photos.js") as {
  getCJ7PlayerPhotoSources: (player: unknown) => {
    src: string;
    srcSet: string;
  } | null;
};

export function playerPhotoSources(player: unknown) {
  return photos.getCJ7PlayerPhotoSources(player);
}

export function playerPhoto(player: unknown, fallback = "/assets/icons/user.svg") {
  return playerPhotoSources(player)?.src || fallback;
}
