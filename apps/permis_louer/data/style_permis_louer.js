{
  const stylesPermisLouer = [
    // 1. Halo blanc extérieur pour détacher nettement la limite du fond de carte
    new ol.style.Style({
      stroke: new ol.style.Stroke({
        color: "rgba(255, 255, 255, 0.9)",
        width: 6,
      }),
    }),
    // 2. Contour rouge brique vif + remplissage léger pour garder les rues lisibles
    new ol.style.Style({
      fill: new ol.style.Fill({
        color: "rgba(211, 47, 47, 0.18)",
      }),
      stroke: new ol.style.Stroke({
        color: "#d32f2f",
        width: 3,
      }),
    }),
  ];

  // Le nom doit correspondre exactement au nom du fichier sans .js ("style_permis_louer")
  new CustomStyle("style_permis_louer", function (feature, resolution) {
    return stylesPermisLouer;
  });
}