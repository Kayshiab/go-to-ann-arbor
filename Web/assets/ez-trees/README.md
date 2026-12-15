# EZ Tree close-detail assets

These geometry-only GLBs were generated from [EZ Tree at
dcf309bd86bd521083d9c70f01f2de45fdc7c457](https://github.com/dgreenheck/ez-tree/tree/dcf309bd86bd521083d9c70f01f2de45fdc7c457).
See [the MIT license](../../LICENSE-ez-tree). The three bark maps are
[ambientCG Bark001](https://ambientcg.com/view?id=Bark001) under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

## Rebuild

From the game repository root, with Node 22.15 or newer and Git LFS installed:

```sh
git clone https://github.com/dgreenheck/ez-tree.git /tmp/ez-tree-source
git -C /tmp/ez-tree-source checkout dcf309bd86bd521083d9c70f01f2de45fdc7c457
git -C /tmp/ez-tree-source lfs pull --include='src/app/public/textures/bark/Bark001_1K-JPG/*' --exclude=''
node scripts/bake-ez-trees.mjs /tmp/ez-tree-source
```

The bake uses the game's bundled Three.js and upstream's geometry API. At load
time the game fits each variant to its native tree, remaps foliage UVs to the
game's atlas, and prepares the crown and wind attributes for the tree shader.

Use `?golfTrees=0` to compare native trees at the same quality setting. Add
`renderProfile=1` to log frame-time percentiles in a game session.
