/** Keep internal depth ordering even with a companion against the near plane. */
export const VIEWMODEL_NEAR=.04;
// Arm chain + bounded shoulder reach + tool remain inside this conservative depth.
export const VIEWMODEL_MAX_DEPTH=2;
export function viewmodelDepthScale(clearance:number):number {
  return Math.min(1,Math.max(.001,clearance-VIEWMODEL_NEAR-.003)/(VIEWMODEL_MAX_DEPTH-VIEWMODEL_NEAR));
}
export function viewmodelDepth(depth:number,scale:number):number {
  return VIEWMODEL_NEAR+(depth-VIEWMODEL_NEAR)*scale;
}
export const VIEWMODEL_DEPTH_GLSL=`float vmDepth=${VIEWMODEL_NEAR}+(-mvPosition.z-${VIEWMODEL_NEAR})*uViewmodelDepthScale;`;
