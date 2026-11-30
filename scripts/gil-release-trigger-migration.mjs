import {releaseBuildRequest} from './gil-candidate-preflight.mjs';

// The unified controller at 341fb0fb and the diagnostic-push-only controller
// differ in the trigger list and in archive naming, lookup and readback verification.
// Recognize those exact policy bytes. A later build-policy edit earns a new key.
const migration = [
  ['03808ddb78683f4749a496350339f5c2622891475e543867766c470f24a5b3e7', '6189f4e35289d4b8d83112647319cfb243ee17ba7027303ec604e7da4f1bd682'],
  ['18480ebbad596343e5342c75935d24e165610406220f2e5264e54ad397434a26'],
  ['d02481b885efb0aa4e86951dab8c86fdc28864c4e463bae9b6dc6d0fcb86f7f2'],
  ['842f2def14a7d793ee0b714201f096679d1dc5a8ae31c8d5e72bf735979d9588', '121196f3ace161e8dc8e3ab36343a18dbde9ac635a372e9cead173686a7d0411'],
  ['2ea667ebedb6202c899f0a86ed4a8794a2101f013157a046658038f4a8f6bfd1'],
  ['c08ad6555b8f3c7914625f96f730076a5a7ce1e03b9edeeaa8729ded00530bb9', '0fc65dc9cbefcd6c0d1887fe0245f83052005778c26d64306345419bb922157c'],
];

export function releaseRequestBeforeTriggerChange(request, checks) {
  const {checkedFiles} = request;
  if (checkedFiles?.length !== migration.length ||
      !migration.every(([previous, current = previous], index) => checkedFiles[index] === current)) return;
  return releaseBuildRequest(request.configuration.workKey, request.sourceSha, request, checks,
    migration.map(([previous]) => previous));
}
