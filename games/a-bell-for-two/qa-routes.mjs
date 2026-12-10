// Authored acceptance lines serve as witnesses for all four final outcomes.
// They exercise the same API as the board, including cool-downs and damage.
export const early = [
  'mb4 md4 mf4 mf6',
  'ma1 ma5 md5 md3 me3 mf3 mf6',
  'mc1 mc2 mc5 mb5 me5 mf5 mf2 mf6',
  'rb2 ma1 ma2 rb2 ma3 wa3 ma5 re5 mb5 re5 md5 md3 mf3 mf6',
];
export const late = {
  cloth: [
    'ma5 mb5 pd3 mf3 mf6',
    'mc1 mc2 md2 pb4 mb6 pc5 mc2 pe4 mf4 mf6',
    'ma6 ma2 pc4 md4 pf2 mf4 me4 me6 we6 mf6',
  ],
  pole: [
    'ma5 mb5 pd6 mf6 mf3 mf6',
    'pc2 me2 md2 pc4 mb4 mb6 mb4 pc2 mf2 mf4 mf6',
    'ma6 ma3 pc2 mf2 pe4 me6 we6 mf6',
  ],
};
export const finale = {
  cloth: {strike:'pb2 md2 pf4 mf5 pe4 sd4', relay:'pb2 md2 pf4 mf5 pd3 mc3 mc5 pb6 ma6 ma3 mf3 mf6'},
  pole: {strike:'pc2 md2 pf3 mf5 pe3 md3 sd4', relay:'pc2 md2 pf3 mf5 pd6 md5 pb6 wb6 pd5 md6 mf6'},
};

