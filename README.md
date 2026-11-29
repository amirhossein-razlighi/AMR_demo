# Gaussian Splatting SLAM: interactive demos

Companion site for our AMR reading-club talk (University of Cyprus) on
[Gaussian Splatting SLAM](https://arxiv.org/abs/2312.06741) by Matsuki, Murai, Kelly and Davison (CVPR 2024).

Live: https://amirhossein-razlighi.github.io/AMR_demo/

| Section | What you can do |
|---|---|
| 1 · One Gaussian | change μ, scale, rotation, opacity, colour; orbit; see the "needle" ambiguity |
| 2 · Rendering | front-to-back alpha blending along one ray; transmittance and depth |
| 3 · Tracking | freeze the map, optimise the camera pose; soft vs sharp Gaussians (basin of convergence) |
| 4 · Mapping | slide Gaussians along their rays until two views agree; prune; joint pose optimisation |
| 5 · Keyframes | covisibility (IoU) threshold and the sliding window |
| 6 · Drift | accumulated pose error, ghost geometry, what loop closure would do |

Plain HTML, CSS and JavaScript, no build step. All demos are simplified simulations for teaching, not the paper's code.

Authors: Amir Razlighi, Arina Kostina.
