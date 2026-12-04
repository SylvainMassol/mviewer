{
  const styleParcelles = new ol.style.Style({
    stroke: new ol.style.Stroke({
      color: "rgba(30, 30, 30, 0.85)",
      width: 1
    }),
    fill: new ol.style.Fill({
      color: "rgba(255, 255, 255, 0.01)" // Permet le clic éventuel tout en restant transparent
    })
  });

  const styleBatiments = new ol.style.Style({
    stroke: new ol.style.Stroke({
      color: "rgba(80, 80, 80, 0.9)",
      width: 0.8
    }),
    fill: new ol.style.Fill({
      color: "rgba(120, 120, 120, 0.25)"
    })
  });

  const styleSections = new ol.style.Style({
    stroke: new ol.style.Stroke({
      color: "rgba(0, 0, 0, 0.9)",
      width: 2,
      lineDash: [6, 4]
    })
  });

  // Style dynamique pour les numéros de parcelles (affichés à fort zoom)
  const labelStyleCache = {};
  function getNumeroStyle(numero, resolution) {
    if (resolution > 2.5) return null; // Masque les numéros au-delà du zoom ~16 pour éviter la surcharge
    if (!labelStyleCache[numero]) {
      labelStyleCache[numero] = new ol.style.Style({
        text: new ol.style.Text({
          text: String(numero),
          font: "bold 11px sans-serif",
          fill: new ol.style.Fill({ color: "#111111" }),
          stroke: new ol.style.Stroke({ color: "#ffffff", width: 2.5 }),
          overflow: false
        })
      });
    }
    return labelStyleCache[numero];
  }

  const cadastreStyle = function (feature, resolution) {
    const layerName = feature.get("layer");

    if (layerName === "parcelles") {
      const numero = feature.get("numero");
      const numStyle = numero ? getNumeroStyle(numero, resolution) : null;
      return numStyle ? [styleParcelles, numStyle] : styleParcelles;
    }
    if (layerName === "batiments") {
      return resolution <= 5 ? styleBatiments : null;
    }
    if (layerName === "sections") {
      return styleSections;
    }
    return null;
  };

  const layer = new ol.layer.VectorTile({
    source: new ol.source.VectorTile({
      format: new ol.format.MVT(),
      url: "https://openmaptiles.data.gouv.fr/data/cadastre/{z}/{x}/{y}.pbf",
      maxZoom: 16, // Les tuiles PBF Etalab sont générées jusqu'au zoom 16 et sur-zoomées proprement au-delà
      attributions: "© DGFiP - Etalab (cadastre.data.gouv.fr)"
    }),
    style: cadastreStyle,
    declutter: true,
    opacity: 0.95
  });

  new CustomLayer("cadastre_etalab", layer);
}