# Nightfall

The character in `nightfall.glb` is adapted from the VRoid Studio beta [HairSample_Male and Sakurada_Fumiriya](https://github.com/madjin/vrm-samples/tree/HEAD/vroid/beta) samples. Both source VRMs identify their license as [CC0](https://creativecommons.org/publicdomain/zero/1.0/).

HairSample_Male SHA-256 is `7aeca142dabbc26ba0f5b9c998c8f3cb6df341287d67788427ac837223785a3f`.
Sakurada_Fumiriya SHA-256 is `d8fb05f33e377df028cb6b9d58c441ce68326c41fa23f6c735d40c65ae3dc710`. Selected strands and the hair lining were fitted to the new head shape.

The runtime asset contains 35,235 triangles, 17 joints and three expression targets. It has a new bind pose, fitted clothing, modified hair and face maps, and merged skin weights. Textures are embedded at up to 1024 pixels on the long edge. The gameplay skeleton supplies the pose. Accessories, blades, scabbards and coat tails are rendered separately by the stage. The built-in mesh remains available during loading and on failure.

When re-exporting, retain joint and material names, expression order (blink, focus, shout) and local positions. The stage assumes metres and +Z forward. Verify the GLB with the Khronos glTF Validator and inspect the equipment view, weapon swap, thrust and overhead finish.
