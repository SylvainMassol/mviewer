{
  const stylePolygonSimple = new ol.style.Style({
    // Remplissage intérieur (format RGBA : Rouge, Vert, Bleu, Opacité de 0 à 1)
    fill: new ol.style.Fill({
      color: "rgba(41, 128, 185, 0.25)",
    }),
    // Bordure du polygone
    stroke: new ol.style.Stroke({
      color: "#2980b9",
      width: 2,
      // lineDash: [6, 4], // Décommenter pour un contour en pointillés
    }),
  });

  // Exposition obligatoire du style pour mviewer (le nom correspond à l'id de la couche ou du fichier)
  new CustomStyle("style_test", function (feature, resolution) {
    return [stylePolygonSimple];
  });
}