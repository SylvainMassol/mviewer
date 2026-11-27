{
  const stylesPermisLouer = [
    // Halo blanc extérieur
    new ol.style.Style({
      stroke: new ol.style.Stroke({
        color: "rgba(255, 255, 255, 0.9)",
        width: 6,
      }),
    }),
    // Contour rouge vif + remplissage translucide
    new ol.style.Style({
      fill: new ol.style.Fill({
        color: "rgba(211, 47, 47, 0.22)",
      }),
      stroke: new ol.style.Stroke({
        color: "#d32f2f",
        width: 3,
      }),
    }),
  ];

  const layer = new ol.layer.Vector({
    source: new ol.source.Vector({
      url: "apps/permis_louer/data/permis_louer.geojson",
      format: new ol.format.GeoJSON(),
    }),
    style: stylesPermisLouer,
  });

  new CustomLayer("permis_louer", layer);
}