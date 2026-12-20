import itemsJson from "../../data/zh_CN/items.json";

const baseURL =
	"https://penguacestergonenemypresslabdbdareprtsterradragonsheets.stinggy.com";

export const operatorAvatar = (charId: string, elite?: number): string => {
	const basePath = `${baseURL}/cn/arts/charavatars/${charId}`;
	if (charId === "char_002_amiya" && elite === 1) {
		return `${basePath}_1+.webp`;
	} else if (charId === "char_1037_amiya3") {
		return `${basePath}_2.webp`;
	} else if (elite === 2) {
		return `${basePath}_2.webp`;
	}
	return `${basePath}.webp`;
};
export const operatorSplash = (
	charId: string,
	portraitId: string,
	skinType: string
): string => {
	if (skinType === "skin") {
		return `${baseURL}/cn/arts/characters/${charId}/${encodeURIComponent(portraitId)}b.webp`;
	}
	return `${baseURL}/cn/arts/characters/${charId}/${encodeURIComponent(portraitId)}.webp`;
};

// The R2 bucket doesn't send CORS headers, which WebGL needs to read textures,
// so in dev Spine assets go through the Vite proxy in astro.config.mjs.
// In production the bucket needs a CORS policy allowing the site's origin.
const spineBaseURL = import.meta.env.DEV ? "/__r2" : baseURL;

export interface DynIllustUrls {
	/** Binary Spine skeleton (most dynamic illustrations). */
	skel: string;
	/** JSON Spine skeleton; a few are exported as `.prefab` by Arknights Studio. */
	json: string;
	atlas: string;
	/**
	 * URL of an atlas page's texture. The atlas names pages `<name>.png`, but the
	 * bucket stores them as webp next to the atlas. Some atlases have two pages.
	 */
	texture: (pageName: string) => string;
}

/**
 * File names on the bucket come from asset names inside the game bundle, which
 * occasionally don't match the dynIllustId. Keyed by dynIllustId.
 */
const DYN_ILLUST_FILE_OVERRIDES: Record<
	string,
	{ skel?: string; atlas?: string }
> = {
	// The skeleton is named after the second atlas page.
	dyn_illust_char_2014_nian_2: { skel: "dyn_illust_char_2014_nian2" },
	// The bundle's asset names drop the "#5".
	"dyn_illust_char_4087_ines_ambienceSynesthesia#5": {
		skel: "dyn_illust_char_4087_ines_ambienceSynesthesia",
		atlas: "dyn_illust_char_4087_ines_ambienceSynesthesia",
	},
};

/**
 * Builds Spine asset URLs for a skin's dynamic illustration (`dynIllustId` in skin_table).
 *
 * Layout on the bucket, as produced by sanity-pack's Arknights Studio unpacker:
 * - skins (`#` in the id): `cn/arts/dynchars/{charId}/{dynIllustId}.*`
 * - E2 art (`_2` suffix): `cn/arts/dynchars/{charId}/{dynIllustId}/{dynIllustId without _2}.*`
 */
export const operatorDynIllust = (
	skinId: string,
	dynIllustId: string
): DynIllustUrls => {
	const charId = skinId.split(/[@#]/)[0];
	const isSkin = dynIllustId.includes("#");
	const dir = `${spineBaseURL}/cn/arts/dynchars/${charId}${
		isSkin ? "" : `/${encodeURIComponent(dynIllustId)}`
	}`;
	const defaultName = isSkin ? dynIllustId : dynIllustId.replace(/_\d+$/, "");
	const overrides = DYN_ILLUST_FILE_OVERRIDES[dynIllustId] ?? {};
	const file = (name: string, ext: string) =>
		`${dir}/${encodeURIComponent(name)}.${ext}`;
	return {
		skel: file(overrides.skel ?? defaultName, "skel"),
		json: file(overrides.skel ?? defaultName, "prefab"),
		atlas: file(overrides.atlas ?? defaultName, "atlas"),
		texture: (pageName) => file(pageName.replace(/\.png$/, ""), "webp"),
	};
};

export const operatorSplashAvatar = (avatarId: string): string => {
	return `${baseURL}/cn/arts/charavatars/${encodeURIComponent(
		avatarId
	)}.webp`;
};

export const enemyAvatar = (enemyId: string): string => {
	return `${baseURL}/cn/arts/enemies/${encodeURIComponent(enemyId)}.webp`;
};

export const tokenImage = (id: string): string =>
	`${baseURL}/cn/arts/charavatars/${encodeURIComponent(id)}.webp`;

export const operatorClassIcon = (operatorClass: string): string =>
	`${baseURL}/unknown/classsvg/icon-${operatorClass.toLocaleLowerCase()}.svg`;

export const operatorBranchIcon = (subProfessionId: string): string =>
	`${baseURL}/cn/arts/ui/subprofessionicon/sub_${subProfessionId}_icon.webp`;

export const skillIcon = (iconId: string | null, skillId: string): string =>
	`${baseURL}/cn/arts/skills/skill_icon_${iconId ?? skillId}.webp`;

export const moduleImage = (moduleId: string): string =>
	`${baseURL}/cn/arts/ui/uniequipimg/${moduleId}.webp`;

export const moduleTypeImage = (moduleType: string): string =>
	`${baseURL}/cn/arts/ui/uniequiptype/${moduleType}.webp`;

export const itemImage = (itemId: string): string => {
	return `${baseURL}/cn/arts/items/${
		itemsJson[itemId as keyof typeof itemsJson].iconId
	}.webp`;
};

export const riicSkillIcon = (riicSkillIcon: string): string =>
	`${baseURL}/cn/arts/building/skills/${riicSkillIcon}.webp`;

export const operatorPortrait = (operatorId: string): string => {
	let filename = `${operatorId}_1`;

	if (operatorId === "char_1001_amiya2") {
		filename = "char_1001_amiya2_2";
	}

	if (operatorId === "char_1037_amiya3") {
		filename = "char_1037_amiya3_2";
	}

	return `${baseURL}/cn/arts/charportraits/${filename}.webp`;
};

export const arbitraryImage = (path: string): string => {
	return `${baseURL}/${path}`;
};
