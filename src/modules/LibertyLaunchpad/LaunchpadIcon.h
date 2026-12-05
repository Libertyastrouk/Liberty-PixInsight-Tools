// Liberty Launchpad module - the box icon, built into the module.
#ifndef __LaunchpadIcon_h
#define __LaunchpadIcon_h

static const char* LAUNCHPAD_ICON_SVG =
   "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"64\" height=\"64\" viewBox=\"0 0 64 64\">\n"
   "  <defs>\n"
   "    <linearGradient id=\"bg\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\">\n"
   "      <stop offset=\"0\" stop-color=\"#16306e\"/>\n"
   "      <stop offset=\"1\" stop-color=\"#060e28\"/>\n"
   "    </linearGradient>\n"
   "    <radialGradient id=\"star\" cx=\"0.5\" cy=\"0.5\" r=\"0.5\">\n"
   "      <stop offset=\"0\" stop-color=\"#ffffff\"/>\n"
   "      <stop offset=\"0.25\" stop-color=\"#ff8278\"/>\n"
   "      <stop offset=\"0.6\" stop-color=\"#eb2837\"/>\n"
   "    </radialGradient>\n"
   "  </defs>\n"
   "  <rect x=\"2\" y=\"2\" width=\"60\" height=\"60\" rx=\"13\" fill=\"url(#bg)\" stroke=\"#4696ff\" stroke-width=\"2\"/>\n"
   "  <rect x=\"11\" y=\"34\" width=\"10\" height=\"10\" rx=\"2\" fill=\"#2f7dff\"/>\n"
   "  <rect x=\"27\" y=\"34\" width=\"10\" height=\"10\" rx=\"2\" fill=\"#2f7dff\"/>\n"
   "  <rect x=\"43\" y=\"34\" width=\"10\" height=\"10\" rx=\"2\" fill=\"#2f7dff\"/>\n"
   "  <rect x=\"11\" y=\"48\" width=\"10\" height=\"7\" rx=\"2\" fill=\"#2f7dff\" opacity=\"0.6\"/>\n"
   "  <rect x=\"27\" y=\"48\" width=\"10\" height=\"7\" rx=\"2\" fill=\"#2f7dff\" opacity=\"0.6\"/>\n"
   "  <polygon points=\"32,5 35,15 45,15 37,21 40,31 32,25 24,31 27,21 19,15 29,15\" fill=\"url(#star)\" stroke=\"#ffe1e1\" stroke-width=\"1\"/>\n"
   "</svg>\n";

#endif
