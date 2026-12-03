import {transparentCardIconsProfile} from './art/transparent-card-icons.mjs';
// Approved native art and layout, with its own fixed artwork inventory.
export const officialAssetsProfile = 'official-assets-battle-v2';
export const officialAssetFlags = Object.freeze({cards:false,menuBackground:false,selectionAvatar:true,battlePortrait:true,monsters:false});
export const refinedReleaseOfficialAssetsProfile = 'official-assets-battle-v3';
export const refinedReleaseOfficialAssetFlags = Object.freeze({...officialAssetFlags,monsters:true});
export function officialAssetFlagsFor({refinedReleaseMonsterArt=false,cards=false}={}) {
 if(typeof cards!=='boolean')throw Error('Official assets cards flag must be an explicit boolean');
 const base=refinedReleaseMonsterArt?refinedReleaseOfficialAssetFlags:officialAssetFlags;
 return cards?Object.freeze({...base,cards:true}):base;
}
export function matchesOfficialAssetFlags(artFeatures={},options={}) {
 const cards=Object.hasOwn(options,'cards')?options.cards:artFeatures?.cards===true;
 const flags=officialAssetFlagsFor({...options,cards});
 return Object.entries(artFeatures??{}).every(([key,value])=>Object.hasOwn(flags,key)&&value===flags[key]);
}
export function validateOfficialAssets(options={}) {
 const {officialAssets=false,lightweight2d=false,v25BattleChrome=false,
  v25CardAssets,v25UiMasks,nativeCardArt,readyCardArt,artFeatures={},performanceArt=false,componentWidgets,prepare,refinedReleaseMonsterArt=false}=options;
 if(typeof officialAssets!=='boolean')throw Error('Official assets must be an explicit boolean');
 if(typeof refinedReleaseMonsterArt!=='boolean'||refinedReleaseMonsterArt&&!officialAssets)
  throw Error('Refined release monsters require an explicit official assets profile');
 if(!officialAssets)return false;
 if(lightweight2d||v25BattleChrome||v25CardAssets!==undefined||v25UiMasks!==undefined
  ||nativeCardArt!==undefined||readyCardArt===true||performanceArt||componentWidgets||prepare)
  throw Error('Official assets require a separate candidate without other art profiles');
 if(!matchesOfficialAssetFlags(artFeatures,{refinedReleaseMonsterArt}))
  throw Error(refinedReleaseMonsterArt?'Official refined release assets require the approved artwork flags':'Official assets preserve the existing Traveler portraits and disable custom scenery and non-refined monsters');
 return true;
}
export function officialAssetsArgs(argv){
 const args=[];let officialAssets=false;
 for(const arg of argv){
  if(!arg.startsWith('--official-assets')){args.push(arg);continue;}
  if(arg!=='--official-assets'||officialAssets)throw Error('Invalid or duplicate official assets option');
  officialAssets=true;
 }
 return {args,officialAssets};
}
export function candidateAssetsArgs(argv){
 const legacyCount=argv.filter(arg=>arg==='--art-version=legacy').length;
 const refined=argv.filter(arg=>arg.startsWith('--refined-release-monsters'));
 if(refined.length>1||refined.some(arg=>arg!=='--refined-release-monsters'))throw Error('Invalid or duplicate refined release monsters option');
 const options=officialAssetsArgs(argv.filter(arg=>arg!=='--art-version=legacy'&&!arg.startsWith('--refined-release-monsters')));
 if(legacyCount>1||legacyCount&&(options.officialAssets||refined.length))throw Error('Conflicting UI profile options');
 return {...options,legacy:legacyCount===1,...(refined.length?{officialAssets:true,refinedReleaseMonsterArt:true}:{})};
}
export function refinedReleaseMonsterArtFromReceipt(receipt){
 const refined=receipt?.officialAssetsProfile===refinedReleaseOfficialAssetsProfile;
 const explicit=Object.hasOwn(receipt??{},'refinedReleaseMonsterArt');
 if(refined?(!explicit||receipt.refinedReleaseMonsterArt!==true):explicit)
  throw Error('Invalid refined release monster profile receipt marker');
 return refined;
}
export function officialAssetsFromReceipt(receipt){
 const value=receipt?.officialAssetsProfile,refinedReleaseMonsterArt=refinedReleaseMonsterArtFromReceipt(receipt);
 if(value===undefined)return false;
 if(![officialAssetsProfile,refinedReleaseOfficialAssetsProfile,'official-assets-first-v1'].includes(value))throw Error('Invalid official assets profile receipt');
 const flags=receipt.artFeatures?.flags;
 const cardsEnabled=flags?.cards===true;
 if(cardsEnabled){
  if(receipt.readyCardArt?.enabled!==true||receipt.readyCardArt?.renderProfile!==transparentCardIconsProfile)
   throw Error('Official assets require transparent 120x82 card icons; legacy 144x64 card art cannot be mixed');
 }else if(receipt.readyCardArt?.enabled===true){
  throw Error('Official assets receipt has conflicting card artwork payload');
 }
 validateOfficialAssets({officialAssets:true,refinedReleaseMonsterArt,artFeatures:flags,
  lightweight2d:receipt.experimentalProfile!==undefined,v25BattleChrome:receipt.experimentalBattleChrome!==undefined,
  v25CardAssets:receipt.v25CardAssets,v25UiMasks:receipt.v25UiMasks,nativeCardArt:receipt.nativeCardArt});
 if(!flags||Object.entries(officialAssetFlagsFor({refinedReleaseMonsterArt,cards:cardsEnabled})).some(([key,value])=>flags[key]!==value))throw Error('Official assets receipt has different artwork flags');
 return true;
}
