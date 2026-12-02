import React, { useEffect, useState, useRef } from 'react';
import { useSubscription, dispatch } from '@flexsurfer/reflex';
import shp from "shpjs";
import { useSetAtom } from 'jotai';
import { NewMap } from '../components/NewMap';
import { mapImageryLibraryAtom, activeMapLayerIdsAtom } from '../state/map';
import SvgIcon from '../components/svg/SvgIcon';
import Modal from '../components/Modal';
import {
  event_ids,
  sub_ids,
  usePlotDesignLocked,
} from '../state/projectWizard';


export const BoundaryStep = ({ imageryList = [] }) => {
  const generationMethod = useSubscription([sub_ids.boundary.generationMethod]) || "manual";
  const aoiFeatures = useSubscription([sub_ids.boundary.aoiFeatures]) || [];
  const aoiFileName = useSubscription([sub_ids.boundary.aoiFileName]) || "";
  const modal = useSubscription([sub_ids.modal]);
  const setMapLibrary = useSetAtom(mapImageryLibraryAtom);
  const setActiveMapLayers = useSetAtom(activeMapLayerIdsAtom);
  const initializedMap = useRef(false);
  const projectType = useSubscription([sub_ids.overview.projectType]) || 'regular';
  const isSimplified = projectType === 'simplified';
  const plotDesignLocked = usePlotDesignLocked();
  const isDrawingActive = generationMethod === "manual" && !plotDesignLocked;

  useEffect(() => {
    setMapLibrary(imageryList);
    if (imageryList && imageryList.length > 0 && !initializedMap.current) {
      const platformItems = imageryList.filter(img => img.visibility === 'platform');
      const defaultImagery = platformItems[0];
      setActiveMapLayers(new Set([defaultImagery]));
      initializedMap.current = true;
    }
  }, [imageryList]);

  const handleMethodChange = (method) => {
    dispatch([event_ids.boundary.clearBoundary]);
    dispatch([event_ids.plots.plotFileName, ""]);
    dispatch([event_ids.plots.plotFeatures, []]);
    dispatch([event_ids.plots.totalPlots, 0]);
    dispatch([event_ids.plots.numPlots, 0]);
    dispatch([event_ids.plots.plotSize, 0]);
    dispatch([event_ids.boundary.generationMethod, method]);
  };

  const handleMapDrawComplete = (drawnFeatureGeoJSON) => {
    const updatedFeatures = [drawnFeatureGeoJSON];
    dispatch([event_ids.boundary.aoiFeatures, updatedFeatures]);
    isSimplified ? dispatch([event_ids.plots.plotSize, 1000]) : null;
    isSimplified ? dispatch([event_ids.plots.numPlots, 1]) : null;

  };

  const loadZippedShapefile = (file) => {
    const reader = new FileReader();

    reader.onload = async () => {
      try {
        const buffer = reader.result;
        const geojson = await shp(buffer);
        const features = geojson?.type === "FeatureCollection" ? geojson.features : [];
        const geometries = features.map((f) => f.geometry);

        if (geometries.length === 0) {
          throw new Error("No valid spatial features found inside Shapefile.");
        }
        dispatch([event_ids.boundary.setBoundaryFromFile, file.name, geometries]);
        isSimplified ? dispatch([event_ids.plots.plotSize, 1000]) : null;
        isSimplified ? dispatch([event_ids.plots.numPlots, 1]) : null;
      } catch (error) {
        dispatch([
          event_ids.errors, [['File Error', [error.message || "Failed to properly parse chosen zipped archive."]]]
        ]);
      }
    };
    reader.onerror = () => {
      dispatch([
        event_ids.errors,
        [['File Error', "Failed to read the file from your local disk space stack."]]        
      ]);
    };
    reader.readAsArrayBuffer(file);
  };

  return (
    <div className="wizard-step-layout">
      {modal?.message && (
        <Modal title={modal.title} onClose={() => dispatch([event_ids.modal, null])}>
          <p>{modal.message}</p>
        </Modal>
      )}
      <div
        className={`wizard-sidebar${plotDesignLocked ? ' is-locked' : ''}`}
        inert={plotDesignLocked ? '' : undefined}
      >
        {plotDesignLocked && (
          <div className="wizard-card mb-2 text-secondary small" style={{ fontWeight: '500' }}>
            The project boundary comes from the template.
            Uncheck "Use template plot design" in Project Overview to change it.
          </div>
        )}
        <div className="card" style={{ width: '100%', padding: '20px' }}>
          
          {/* Method Selection Section */}
          <section style={{ marginBottom: '30px', width: '100%' }}>
            <p className="card-title">
              SELECT PROJECT BOUNDARY GENERATION METHOD <span style={{ color: 'red' }}>*</span>
            </p>
            {/* Option 1: Draw on Map */}
            <div 
              className={generationMethod === "manual" ? "radio-selected-button" : "radio-selection-button"}
              onClick={() => handleMethodChange("manual")}
              style={{ marginBottom: '12px', cursor: 'pointer' }}
            >
              <p className="radio-button-labeled">
                <SvgIcon icon={generationMethod === "manual" ? "radioChecked" : "radio"} size="1.2rem" />
                <span>Draw Project Boundary on Map</span>
              </p>
            </div>
            {/* Option 2: Define from plot file */}
            {isSimplified ? null : (
              <div
                className={generationMethod === "plotFile" ? "radio-selected-button" : "radio-selection-button"}
                onClick={() => handleMethodChange("plotFile")}
                style={{ marginBottom: '12px', cursor: 'pointer' }}
              >
                <p className="radio-button-labeled">
                  <SvgIcon icon={generationMethod === "plotFile" ? "radioChecked" : "radio"} size="1.2rem" />
                  <span>Define AOI from plots file</span>
                </p>
              </div>
            )}
            {/* Option 3: Upload Shapefile */}
            <div 
              className={generationMethod === "shpFile" ? "radio-selected-button" : "radio-selection-button"}
              onClick={() => handleMethodChange("shpFile")}
              style={{ cursor: 'pointer' }}
            >
              <p className="radio-button-labeled">
                <SvgIcon icon={generationMethod === "shpFile" ? "radioChecked" : "radio"} size="1.2rem" />
                <span>Define AOI with .shp file</span>
              </p>
            </div>
          </section>
          <hr style={{ borderTop: '1px solid var(--Neutral-Soft-gray)', width: '100%', margin: '20px 0' }} />

          <section style={{ width: '100%' }}>
            {generationMethod === "manual" && (
              <div>
                <p className="font-italic" style={{ fontSize: '0.85rem', color: '#555' }}>
                  * Hold CTRL and click-and-drag a bounding box on the map
                </p>
              </div>
            )}

            {generationMethod === "plotFile" && (
              <div>
                <p className="font-italic" style={{ fontSize: '0.85rem', color: '#666' }}>
                  - No configuration required. Your area boundary track paths will extract automatically when plots load during the next page phase.
                </p>
              </div>
            )}

            {generationMethod === "shpFile" && (
              <div className="d-flex flex-column">
                <p className="font-italic" style={{ fontSize: '0.85rem', color: '#666' }}>
                  - Upload a polygon shapefile of the boundary of your entire project area. Requires a zip of SHP, SHX, DBF, and PRJ files. Define plots in the next step.
                  <a href="https://collect-earth-online-doc.readthedocs.io/en/latest/project/plotsample.html" target="_blank"> Learn more</a>
                </p>

                <label className="text-label-sm" style={{ color: "var(--Navy-Teal)", marginBottom: '8px', fontWeight: 'bold' }}>
                  UPLOAD <span style={{ color: 'red' }}>*</span>
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                  <label 
                    className="btn btn-sm btn-outline-darkgreen py-2 px-3 text-nowrap"
                    htmlFor="project-boundary-file"
                    style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', margin: 0 }}
                  >
                    <SvgIcon icon="plus" size="0.9rem" />
                    Upload .Shp File (zip)
                    <input 
                      type="file"
                      id="project-boundary-file"
                      accept="application/zip"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        const file = e.target.files[0];
                        if (file) loadZippedShapefile(file);
                      }}
                    />
                  </label>
                  <span className="text-label-sm" style={{ color: aoiFileName ? '#333' : '#999', fontStyle: !aoiFileName ? 'italic' : 'normal' }}>
                    {aoiFileName ? `File: ${aoiFileName}` : 'No archive file selected'}
                  </span>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
      <div className="map-area">
        <div className="map-title-overlay">PROJECT BOUNDARY PREVIEW</div>
        <NewMap 
          pan={true}
          allowDrawing={isDrawingActive}
          aoiToShow={aoiFeatures}
          preview={true}
          onDrawComplete={handleMapDrawComplete}
          initZoom={4}
        />
      </div>
    </div>
  );
};
