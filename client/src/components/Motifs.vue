<template>
  <!-- Un motif par créature : on les distingue sans dépendre de la couleur. -->
  <svg width="0" height="0" style="position:absolute" aria-hidden="true">
    <defs>
      <pattern id="m-corail" width=".34" height=".34" patternUnits="userSpaceOnUse"><circle cx=".1" cy=".1" r=".05" fill="#8f1710" opacity=".55" /></pattern>
      <pattern id="m-soufre" width=".3" height=".3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width=".09" height=".3" fill="#a06a00" opacity=".4" /></pattern>
      <pattern id="m-lagon" width=".5" height=".25" patternUnits="userSpaceOnUse"><path d="M0 .13Q.125 0 .25 .13T.5 .13" fill="none" stroke="#0c3a86" stroke-width=".045" opacity=".65" /></pattern>
      <pattern id="m-meduse" width=".25" height=".25" patternUnits="userSpaceOnUse"><circle cx=".12" cy=".12" r=".03" fill="#fff" /></pattern>
      <pattern id="m-encre" width=".4" height=".4" patternUnits="userSpaceOnUse"><path d="M.05 .2H.2" stroke="#4b5570" stroke-width=".04" stroke-linecap="round" /></pattern>
      <pattern id="m-bad" width=".25" height=".25" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width=".08" height=".25" fill="#ff2d2d" /></pattern>
    </defs>
  </svg>
</template>
