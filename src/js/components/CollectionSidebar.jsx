import React, { useState, useEffect } from "react";
import '../../css/sidebar.css';
import SvgIcon from "./svg/SvgIcon";
import _ from "lodash";
import { useAtom, useAtomValue, useSetAtom } from 'jotai';

import { stateAtom } from '../utils/constants';
import { asPercentage } from "../utils/generalUtils";
import { mercator } from "../utils/mercator";
import { SurveyQuestions, DrawingTool } from "./SurveyQuestions.jsx";
import { Sidebar, SidebarCard } from "./Sidebar";
import { LearningMaterialModal } from "./PageComponents";
import {
  PlanetMenu,
  PlanetDailyMenu,
  PlanetTFOMenu,
  SecureWatchMenu,
  SentinelMenu,
  GEEImageMenu,
  GEEImageCollectionMenu,
} from "../imagery/collectionMenuControls";


// Same rules SurveyQuestions uses to decide whether a sample counts as answered.
const isAnswerFilled = (question, ans) => {
  if (!ans) return false;
  if (question.componentType === "input") {
    const val = String(ans.answer ?? "").trim();
    return question.dataType === "number"
      ? val !== "" && !Number.isNaN(Number(val))
      : val !== "";
  }
  return ans.answerId !== null && ans.answerId !== undefined && ans.answerId !== "";
};

// Does child apply, given how its parent was answered on this sample?
const childApplies = (parent, child, parentAns) => {
  if (parent.componentType === "input") return true;
  const allowed = (child.parentAnswerIds || []).map(Number);
  return allowed.length === 0 || allowed.includes(Number(parentAns.answerId));
};

// Only input questions can be optional (via `required`); every other
// question type is always required.
const needsAnswer = (q) => q.componentType !== "input" || !!q.required;

// Walks the question tree for every sample and returns each question that
// applies to that sample but has no answer. Children are only checked when
// their parent is answered with a triggering answer.
export const findMissingAnswers = (
  surveyQuestions = {},
  sampleIds = [],
  userSamples = {}
) => {
  const questions = Object.entries(surveyQuestions || {})
    .map(([id, q]) => ({ ...q, id: Number(id) }))
    .filter((q) => !q.hideQuestion);
  const childrenOf = (parentId) =>
    questions.filter((q) => Number(q.parentQuestionId) === parentId);
  const roots = childrenOf(-1);

  const missing = [];
  sampleIds.forEach((sampleId) => {
    const answers = userSamples?.[sampleId] || {};
    const walk = (q) => {
      const ans = answers[q.id];
      if (!isAnswerFilled(q, ans)) {
        if (needsAnswer(q)) {
          missing.push({ sampleId, questionId: q.id, question: q.question });
        }
        return; // children can't apply until the parent is answered
        // (so a skipped optional input also skips its children)
      }
      childrenOf(q.id).filter((c) => childApplies(q, c, ans)).forEach(walk);
    };
    roots.forEach(walk);
  });
  return missing;
};

const OverviewCard = ({}) => {
  const state = useAtomValue(stateAtom);
  const stats = [{title: 'Total Plots', key: 'totalPlots'},
    {title: 'Total Contributors', key: 'totalUsers'},
    {title: 'Analyzed', icon: 'square', color: '⁨⁨#3019FF', key: 'analyzed'},
    {title: 'Flagged', icon: 'square', color: '#E32312', key: 'flagged'},
    {title: 'Unanalyzed', icon: 'square', color: '#F3FC4F', key: 'unanalyzed'},
    {title: 'Average Collection Time', key: 'averageTime'}];
  function percent (part, total) {
    return (part * 100) / total;
  }
  
  function getStat (statKey) {
    switch (statKey) {
    case 'totalPlots': return state.stats.totalPlots;
    case 'totalUsers': return state.stats.userStats.length;
    case 'analyzed' :  return (state.stats.analyzedPlots +
      " (" + percent(state.stats.analyzedPlots, state.stats.totalPlots).toFixed(2) + "%)");
    case 'flagged' : return state.stats.flaggedPlots;
    case 'unanalyzed': return (state.stats.unanalyzedPlots +
      ' (' + percent(state.stats.unanalyzedPlots, state.stats.totalPlots).toFixed(2) + '%)');
    case 'averageTime': return state.stats.collectionTime + " secs/ plot";    
    }
  };
  
  return (
    <>
      {Object.keys(state.currentPlot).length === 0 &&
        <>
          <SidebarCard title="Plot Statistics">
            <div id="stats-card">
              {state.stats &&
                stats.map(({title, key, icon, color}) => {
                  return (<div className="stat">
                            {icon &&
                              <span
                                style={{color: color}}
                              > ⯀ </span>}
                            <span
                              style={{color: 'gray'}}
                            > {title}: </span>
                            <span
                              style={{fontWeight: 'bold'}}
                            > {getStat(key)}</span>
                          </div>
                  );})}
            </div>         
          </SidebarCard>
          <SidebarCard title="Project Description">
            <div id="overview-card">
              <span>{state.currentProject.description}</span>
            </div>         
          </SidebarCard>
        </>
      }
    </>
  );
};

export function CollectionSidebar ({ processModal, userEmail }) {
  const { currentPlot, currentProject } = useAtomValue(stateAtom);
  const content = (
    <>
      <NewPlotNavigation userEmail={userEmail}/>
      <OverviewCard/>
      {currentPlot.id > 0 && (
        <>
          <ExternalTools />
          {currentProject?.type !== "simplified" && <ImageryOptions />}
          <SurveyQuestions showHeader={true} />
          {currentProject.allowDrawnSamples && <DrawingTool />}
          {!_.isEmpty(currentPlot.extraPlotInfo) && <ExtraPlotInfo />}
        </>
      )}
    </>
  );

  const footer = <SidebarFooter processModal={processModal} />;

  return (
    <Sidebar      
      stateAtom={stateAtom}
      processModal={processModal}
      children={content}
      footer={footer}
      style={{"right": 0, "width": "35vw"}}
    />
  );
};

export const NewPlotNavigation = ({userEmail}) => {
  const setAppState = useSetAtom(stateAtom);
  const {
    currentProject,
    originalUserSamples,
    userSamples,
    currentPlot,
    inReviewMode,
    navigationMode,
    newPlotId,
    userPlotList,
    plotSimilarityDeatils,
    threshold
  } = useAtomValue(stateAtom);
  const userPlotKey = (userPlot) =>
    userPlot?.userPlotId ? `up-${userPlot.userPlotId}` : userPlot?.userId ? `u-${userPlot.userId}` : "";
  const userPlotLabel = (userPlot) => (userPlot.adminReview ? `${userPlot.email} (admin review)` : userPlot.email);
  const userPlots = userPlotList.filter((p) => p.email);
  const [selectedUserPlot, setSelectedUserPlot] = useState(userPlotKey(currentPlot));
  const isQAQCEnabled =
    (currentProject?.designSettings?.qaqcAssignment?.qaqcMethod ?? "none") !== "none";

  // Entering review mode from the default navigation starts on analyzed plots.
  const toggleReviewMode = () =>
    setAppState((s) => {
      const enteringReview = !s.inReviewMode;
      let navMode = s.navigationMode;
      if (enteringReview && navMode === "natural") {
        navMode = "analyzed";
      } else if (!enteringReview && navMode === "qaqc") {
        navMode = "natural";
      }
      return { ...s, inReviewMode: enteringReview, navigationMode: navMode };
    });

  const selectUserPlot = (userPlot) => {
    const answersBySample = Object.fromEntries(
      (userPlot.samples || []).map((sample) => [sample.id, sample.savedAnswers || {}])
    );
    setAppState((s) => ({
      ...s,
      currentPlot: userPlot,
      currentUserId: userPlot.userId,
      userSamples: answersBySample,
      originalUserSamples: answersBySample,
      userImages: Object.fromEntries((userPlot.samples || []).map((sample) => [sample.id, {}])),
      usedKML: userPlot.usedKML ?? false,
      usedGeodash: userPlot.usedGeodash ?? false,
    }));
  };

  useEffect(() => {
    const currentKey = userPlotKey(currentPlot);
    if (userPlots.some((userPlot) => userPlotKey(userPlot) === currentKey)) {
      setSelectedUserPlot(currentKey);
    } else {
      setSelectedUserPlot(userPlots.length > 0 ? userPlotKey(userPlots[0]) : "");
      if (userPlots.length > 0) {
        selectUserPlot(userPlots[0]);
      }
    }
  }, [userPlotList, currentPlot]);

  function hasChanged () {
    return !_.isEqual(userSamples, originalUserSamples);}
  
  function confirmUnsaved () {
    return !hasChanged() ||
      confirm(
        "You have unsaved changes. Any unsaved responses will be lost. Are you sure you want to continue?"
      );}

  function navToPlot (direction) {    
    if (confirmUnsaved()) {
      setAppState (s => ({
        ...s,
        getNewPlot: true,
        navDirection: direction
      }));
    }
  };
  
  const navToPlotId = () => {
    if (!isNaN(newPlotId)) {
      if (confirmUnsaved()) {
        setAppState(s => ({...s, getNewPlot: true, navDirection: 'id'}));
      }
    } else {
      setAppState (prev => ({ ... prev, modal: {alert: {alertType: "Plot Navigation Alert", alertMessage: "Please enter a number to go to plot."}}}));
    }
  };

  const handleUserPlotSelect = (e) => {
    const userPlot = userPlots.find((p) => userPlotKey(p) === e.target.value);
    if (userPlot && confirmUnsaved()) {
      setSelectedUserPlot(e.target.value);
      selectUserPlot(userPlot);
    }
  };

  const ProjectStats = () => {
    const { stats, } = useAtomValue(stateAtom);
    const { totalPlots,
      analyzedPlots,
      unanalyzedPlots,
      flaggedPlots,
      userStats,
      collectionTime,
    } = stats;
    const currentUserStats = userStats.filter(({email}) => email === userEmail)[0];
    const userAverageTime = (currentUser) => {
      const { seconds, timedPlots } = currentUser;
      return (seconds / timedPlots).toFixed(2);
    };
    const hasAssignedPlots = currentUserStats?.assigned > 0;
    const myPlots = hasAssignedPlots ? currentUserStats.assigned : totalPlots;
    const myRemainingPlots = hasAssignedPlots
      ? Math.max(currentUserStats.assigned - currentUserStats.analyzed - currentUserStats.flagged, 0)
      : unanalyzedPlots;
    const withPercent = (value) => `${value} (${asPercentage(value, myPlots)}%)`;

    return (
      <>
        <div
          className="modal-spoofer"
          onClick={()=>{setAppState((s) => ({... s, showInfoModal: !s.showInfoModal}));}}
          style={{backgroundColor: 'red',
            position: 'fixed',
            top: 0,
            left: 0,
            opacity: 0,
            width: '100vw',
            height: '100vh'}}>
        </div>
        <div
          style={{
            position: "absolute",
            zIndex: "1",
            top: "45px",
            width: "100%",
            paddingRight: "2rem"
          }}>
          <SidebarCard
            showHeader={false}>
            <label className="stats-header m-0 mr-3">Project Statistics</label>
            <div className="stats-row">
              <label className="m-0 mr-3">--Total</label>
              <span>{totalPlots}</span>
            </div>
            <div className="stats-row">
              <label className="m-0 mr-3">--Analyzed</label>
              <span>{analyzedPlots}</span>
            </div>
            <div className="stats-row">
              <label className="m-0 mr-3">--Unanalyzed</label>
              <span>{unanalyzedPlots}</span>
            </div>
            <div className="stats-row">
              <label className="m-0 mr-3">--Flagged</label>
              <span>{flaggedPlots}</span>
            </div>
            <div className="stats-row">
              <label className="m-0 mr-3">--Total Contributors</label>
              <span>{userStats.length}</span>
            </div>
            {collectionTime &&
              <div className="stats-row">
                <label className="m-0 mr-3">--Average Collection Time</label>
                <span>{(collectionTime / (totalPlots - unanalyzedPlots)).toFixed(2)}s</span>
              </div>}
            {currentUserStats &&
              <>
                <label className="stats-header m-0 mr-3">My Statistics</label>
                <div className="stats-row">
                  <label className="m-0 mr-3">--Analyzed</label>
                  <span>{withPercent(currentUserStats.analyzed)}</span>
                </div>
                <div className="stats-row">
                  <label className="m-0 mr-3">--Flagged</label>
                  <span>{withPercent(currentUserStats.flagged)}</span>
                </div>
                <div className="stats-row">
                  <label className="m-0 mr-3">--Remaining Plots</label>
                  <span>{withPercent(myRemainingPlots)}</span>
                </div>
                <div className="stats-row">
                  <label className="m-0 mr-3">--My Average Time</label>
                  <span>{userAverageTime(currentUserStats)}s</span>
                </div>
              </>}
          </SidebarCard>
        </div>
      </>);};

  return (
    <SidebarCard      
      infoButton={true}
      infoPopup={<ProjectStats />}
      onInfoClick={()=>{setAppState((s) => ({... s, showInfoModal: !s.showInfoModal}));}}
      title={
        <>         
          <span style={{textTransform: "none"}}> {currentProject?.name} </span>
          <span className="sidebar-subtitle"> ({currentProject?.numPlots} Plots)</span>
        </>
      }
      infoText="Navigate between plots and manage review mode"
    >
      <label className="sidebar-label">Navigate</label>
      <select
        className="sidebar-select"
        value={navigationMode}
        onChange={(e) => setAppState((s) => ({ ...s, navigationMode: e.target.value }))}
      >
        <option value="natural">Default</option>
        <option value="analyzed">Analyzed plots</option>
        <option value="unanalyzed">Unanalyzed plots</option>
        <option value="flagged">Flagged plots</option>
        <option value="similar" disabled={!currentProject?.plotSimilarityDetails?.referencePlotId}>Similar Plots</option>
        {inReviewMode && isQAQCEnabled && <option value="qaqc">Disagreement</option>}
      </select>

      {currentProject?.isProjectAdmin && (
        <>
          <div className="sidebar-mode">
            <label className="sidebar-switch">
              <input
                type="checkbox"
                checked={inReviewMode}
                onChange={toggleReviewMode}
              />
              <span className="sidebar-slider round"></span>
            </label>
            <span className="mode-label">Admin Review</span>
          </div>
        </>
      )}

      {currentPlot?.id > 0 ? (
        <>
          <div className="sidebar-plot-navigation">
            <input
              className="flex flex-col-6"
              placeholder={
                navigationMode === "similar"
                  ? "Reference Plot Id: " + currentProject?.plotSimilarityDetails?.referencePlotId
                  : currentPlot?.visibleId
                    ? "Current Plot: " + currentPlot?.visibleId
                    : "Select a Plot to begin"
              }
              value={newPlotId}
              onChange={(e) => setAppState((s) => ({ ...s, newPlotId: e.target.value }))}
            />
            <button className="btn outline" onClick={() => navToPlot("previous")}
                    style={{borderColor:"var(--Navy-Teal)", color: "var(--Navy-Teal)"}}>
              <SvgIcon icon="leftArrow" size="0.9rem" />
            </button>
            <button className="btn outline" onClick={() => navToPlot("next")}
                    style={{borderColor:"var(--Navy-Teal)", color: "var(--Navy-Teal)"}}>
              <SvgIcon icon="rightArrow" size="0.9rem" />
            </button>
            <label className="btn filled" onClick={navToPlotId}
                   style={{backgroundColor: "var(--Navy-Teal)"}}>
              Go To Plot
            </label>
          </div>
          {navigationMode === "similar" && (
            <div className="sidebar-mode">
              <span>Reference Plot: {currentProject?.plotSimilarityDetails?.referencePlotId}</span>
              <span>{" "}Reference Year: {currentProject?.plotSimilarityDetails?.years?.[0] ?? "N/A"}</span>
            </div>
          )}
        </>
      ) : (
        <div className="sidebar-plot-navigation">
          <button
            className="btn filled"
            style={{ width: "max-content" ,
                     backgroundColor: "var(--Navy-Teal)"}}
            onClick={() => navToPlot("next")}
          >
            Start Collecting
          </button>
        </div>
      )}
      {inReviewMode && userPlots.length > 0 && (
        <div style={{ margin: "10px 0" }}>
          <label className="sidebar-label">Select User:</label>
          <select
            className="sidebar-select"
            onChange={handleUserPlotSelect}
            value={selectedUserPlot}
          >
            <option value="" disabled>
              Choose an email
            </option>
            {userPlots.map((userPlot) => (
              <option key={userPlotKey(userPlot)} value={userPlotKey(userPlot)}>
                {userPlotLabel(userPlot)}
              </option>
            ))}
          </select>
        </div>
      )}
      {navigationMode === "qaqc" && (
        <div style={{ display: "grid", gap: "8px", margin: "10px 0" }}>
          <label className="sq-range-label" htmlFor="disagreement-threshold">
            Disagreement: {threshold}%
          </label>
          <div className="sq-range-wrap">
            <input
              id="disagreement-threshold"
              className="sq-range"
              type="range"
              min="0"
              max="100"
              step="5"
              value={threshold}
              onChange={(e) =>
                setAppState((s) => ({ ...s, threshold: parseInt(e.target.value, 10) }))
              }
            />
          </div>
        </div>
      )}
      {navigationMode === "qaqc" && currentPlot?.id > 0 && (
        <div className="sidebar-mode">
          <button
            className="btn outline"
            type="button"
            onClick={() =>
              window.open(
                `/user-disagreement?projectId=${currentProject?.id}&plotId=${currentPlot.id}&threshold=${threshold}`,
                `disagreement_${currentProject?.id}`
              )
            }
          >
            View Disagreements
          </button>
        </div>
      )}
    </SidebarCard>
  );
};

export const ExtraPlotInfo = () => {
  const { currentPlot } = useAtomValue(stateAtom);
  const entries = Object.entries(currentPlot?.extraPlotInfo || {}).sort(([keyA], [keyB]) =>
    keyA.localeCompare(keyB, undefined, { numeric: true, sensitivity: "base" })
  );

  const formatValue = (value) => {
    if (value === null || value === undefined || value === "") return "N/A";
    return typeof value === "object" ? JSON.stringify(value) : String(value);
  };

  return (
    <SidebarCard title="Extra Plot Information" collapsible>
      <div className="extra-info-grid">
        {entries.map(([key, value]) => (
          <div className="extra-info-item" key={key}>
            <span className="extra-info-key">{key}:</span>
            <span className="extra-info-value">{formatValue(value)}</span>
          </div>
        ))}
      </div>
    </SidebarCard>
  );
};

export const ExternalTools = () => {
  const [auxWindow, setAuxWindow] = useState(null);
  const [state, setState] = useAtom(stateAtom);
  const {
    currentPlot,
    currentProject,
    KMLFeatures,
  } = useAtomValue(stateAtom);
  const [showLearningMaterial, setShowLearningMaterial] = useState(false);

  const loadGEEScript = () => {
    let urlParams="";
    if(currentPlot?.plotGeom){
      urlParams = currentPlot?.plotGeom?.includes("Point")
        ? currentProject?.plotShape === "circle"
          ? "center=[" +
            mercator.parseGeoJson(currentPlot?.plotGeom).getCoordinates() +
            "];radius=" +
            currentProject?.plotSize / 2
          : "geoJson=" +
            mercator.geometryToGeoJSON(
              mercator.getPlotPolygon(
                currentPlot?.plotGeom,
                currentProject?.plotSize,
                currentProject?.plotShape
              ),
              "EPSG:4326",
              "EPSG:3857",
              5
            )
        : "geoJson=" + currentPlot?.plotGeom;
    }
    if (auxWindow) auxWindow.close();
    const win = window.open(
      "https://collect-earth-online.projects.earthengine.app/view/ceo-plot-ancillary-hotfix#" + urlParams
    );
    setAuxWindow(win);
  };
  const openInGoogleEarth = () => {
    let plotGeom=[0,0];
    if(currentPlot?.plotGeom){
      plotGeom = mercator.getCentroid((currentPlot?.plotGeom || "{}"), true);
      if (!plotGeom || plotGeom.length < 2) {
        console.warn("Invalid coordinates");
        return;
      }
    }
    const [lng, lat] = plotGeom;
    const url = `https://earth.google.com/web/@${lat},${lng},1000a,100d,35y,0h,0t,0r`;
    window.open(url, "_blank");
  };

  const toggleLearningMaterial = () => {
    setShowLearningMaterial((prev) => !prev);
  };

  const showGeoDash = () => {
    const plotRadius = currentProject?.plotSize
      ? currentProject?.plotSize / 2.0
      : mercator.getViewRadius(state.mapConfig);
    setState(s => ({...s, usedGeodash: true }));
    window.open(
      "/geo-dash?" +
        `institutionId=${currentProject?.institution}` +
        `&projectId=${currentProject?.id}` +
        `&visiblePlotId=${currentPlot?.visibleId}` +
        `&plotId=${currentPlot?.id}` +
        `&plotExtent=${encodeURIComponent(JSON.stringify(mercator.getViewExtent(state.mapConfig)))}` +
        `&plotShape=${
          currentPlot?.plotGeom?.includes("Point") ? currentProject?.plotShape : "polygon"
        }` +
        `&center=${currentPlot?.plotGeom?.includes("Point") ? currentPlot?.plotGeom : ""}` +
        `&radius=${plotRadius}`,
      `_geo-dash_${currentProject?.id}`
    );
  };

  const downloadKML = () => {
    const blob = new Blob([KMLFeatures], { type: "application/vnd.google-earth.kml+xml" });
    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement("a"), {
      href: url,
      download: `ceo_projectId-${currentProject?.id}_plotId-${currentPlot?.visibleId}.kml`
    });
    setState(s => ({...s, usedKML: true}));

    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <SidebarCard
      title="External Tools"
      infoText="Access external applications like GeoDash, Google Earth, and GEE Script"
    >
      <div className="ext-grid">
        <button className="ext-btn" onClick={downloadKML}
                style={{borderColor:"var(--Navy-Teal)", color: "var(--Navy-Teal)"}}>
          <span>Download Plot KML</span>
        </button>

        {currentProject?.projectOptions?.showGEEScript ?
         <button className="ext-btn" onClick={loadGEEScript}
                 style={{borderColor:"var(--Navy-Teal)", color: "var(--Navy-Teal)"}}>
            <span>Go To GEE Script</span>
          </button>
          : <></>}

        <button className="ext-btn" onClick={showGeoDash}
        style={{borderColor:"var(--Navy-Teal)", color: "var(--Navy-Teal)"}}>
          <span>Open GeoDash</span>
        </button>

        <button className="ext-btn" onClick={openInGoogleEarth}
        style={{borderColor:"var(--Navy-Teal)", color: "var(--Navy-Teal)"}}>
          <span>Go To Google Earth Web</span>
        </button>

        {currentProject.learningMaterial ?
         <button className="ext-btn" onClick={toggleLearningMaterial}
                 style={{borderColor:"var(--Navy-Teal)", color: "var(--Navy-Teal)"}}>
            <span>Learning Material</span>
          </button>
          : <></>}
      </div>
      {showLearningMaterial && (
        <LearningMaterialModal
          learningMaterial={currentProject?.learningMaterial}
          onClose={toggleLearningMaterial}
        />
      )}
    </SidebarCard>
  );
};


export const SidebarFooter = ({ processModal }) => {

  const {
    currentProject,
    currentPlot,
    collectionStart,
    userSamples,
    currentUserId,
    imageryIds,
    mapConfig,
    userImages,
    remainingPlotters,
    usedKML,
    usedGeodash,
    inReviewMode,
    answerMode,
  } = useAtomValue(stateAtom);
  const setAppState = useSetAtom(stateAtom);

  const hasAnswers = () =>
    _.some(Object.values(userSamples), (sample) => !_.isEmpty(sample)) ||
      _.some(Object.values(userSamples), (sample) => !_.isEmpty(sample));

  const confirmFlag = () =>
    hasAnswers() ||
      confirm(
        "Flagging this plot will delete your previous answers. Are you sure you want to continue?"
      );

  const navToNextPlot = () => {
    return setAppState(s => ({
      ...s,
      getNewPlot: true,
      navDirection: 'next'
    }));
  };

  const savePlotAnswers = () => {
    processModal("Saving plot answers", () =>
      fetch("/add-user-samples", {
        method: "post",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          projectId: currentProject.id,
          plotId: currentPlot.id,
          confidence: currentProject.projectOptions.collectConfidence
            ? currentPlot.confidence
            : -1,
          confidenceComment: currentProject.projectOptions.collectConfidence
            ? currentPlot.confidenceComment
            : null,
          collectionStart: collectionStart,
          userImages: userImages,
          userSamples,
          newPlotSamples: currentProject.allowDrawnSamples && currentPlot.samples,
          inReviewMode: inReviewMode,
          currentUserId: currentUserId,
          imageryIds: imageryIds,
          projectType: currentProject.type,
          usedKML: usedKML,
          usedGeodash: usedGeodash,
        }),
      }).then((response) => {
        if (response.ok) {
          if (inReviewMode) {
            setAppState(s => ({...s,
              remainingPlotters: remainingPlotters.filter((plotter) => plotter.userId != currentUserId) }));
          }
          if(currentProject.type !== "simplified") {
            return navToNextPlot();
          } else {
            alert("Answers saved successfully!");
          }
        } else {
          console.log(response);
          setAppState(s => ({...s, modal: {alert: {alertType: "Assignment Error", alertMessage: "Error saving your assignments to the database. See console for details."}}}));
        }
      })
    );
  };

  const flagPlot = () => {
    if (confirmFlag()) {
      processModal("Saving flagged plot", () =>
        fetch("/flag-plot", {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            projectId: currentProject.id,
            plotId: currentPlot.id,
            collectionStart: collectionStart,
            flaggedReason: currentPlot.flaggedReason,
            currentUserId: currentUserId,
          }),
        }).then((response) => {
          if (response.ok) {
            return navToNextPlot();
          } else {
            console.log(response);
            setAppState(s => ({...s, modal: {alert: {alertType: "Plot Flagging Error", alertMessage: "Error flagging plot as bad. See console for details."}}}));
          }
        })
      )
    }
  };

  const resetPlotValues = () => {
    setAppState((prev) => {
      const newPlot = prev.currentPlot;
      const copyValues = false;
      const samples = newPlot?.samples || [];

      const bySample = (pick, copy) =>
        Object.fromEntries(samples.map((s) => [s.id, copy ? (pick(s) || {}) : {}]));

      const selectedQuestionId = Number(
        (Object.entries(prev.currentProject?.surveyQuestions || {}).find(
          ([_id, sq]) => sq.parentQuestionId === -1
        )?.[0]) ?? -1
      );

      return {
        ...prev,
        newPlotInput: newPlot.visibleId,
        userSamples: bySample((s) => s.savedAnswers, copyValues),
        originalUserSamples: copyValues
          ? bySample((s) => s.savedAnswers, true)
          : prev.originalUserSamples,
        userImages: bySample((s) => s.userImage, copyValues),
        selectedQuestionId,
        collectionStart: Date.now(),
        unansweredColor: "black",
      };
    });
  };

  const clearAll = (drawTool) => {
    if (
      answerMode === "draw" &&
        confirm("Do you want to clear all samples from the draw area?")
    ) {
      mercator.disableDrawing(mapConfig);
      mercator.removeLayerById(mapConfig, "currentSamples");
      mercator.removeLayerById(mapConfig, "drawLayer");
      mercator.addVectorLayer(
        mapConfig,
        "drawLayer",
        null,
        mercator.ceoMapStyles("draw", "orange")
      );
      mercator.enableDrawing(mapConfig, "drawLayer", drawTool);
    } else if (confirm("Do you want to clear all answers?")) {
      resetPlotValues();
    }
  };

  const checkCanSave = () => {
    const { surveyQuestions, projectOptions } = currentProject;
    const collectConfidence = projectOptions?.collectConfidence;
    const { confidence, confidenceComment } = currentPlot;
    const hasConfidence = Number.isInteger(confidence) && confidence >= 0 && confidence <= 100;
    const hasConfidenceComment = String(confidenceComment ?? "").trim() !== "";
    const confidenceComplete = hasConfidence && hasConfidenceComment;
    const samples = currentPlot.samples || [];
    const sampleIds = samples.map((s) => s.id);
    const hasSamples = sampleIds.length > 0;

    // Validate against userSamples (what actually gets posted), not the
    // derived surveyQuestions[].visible / .answered fields.
    const missing = findMissingAnswers(surveyQuestions, sampleIds, userSamples);
    const allAnswered = missing.length === 0;
    const noneAnswered = sampleIds.every((id) => _.isEmpty(userSamples?.[id]));

    const showAlert = (alertType, alertMessage) =>
      setAppState((prev) => ({ ...prev, modal: { alert: { alertType, alertMessage } } }));

    const describeMissing = () => {
      const visibleIdOf = (id) => samples.find((s) => s.id === id)?.visibleId ?? id;
      const lines = missing
        .slice(0, 5)
        .map(({ sampleId, question }) => `"${question}" on sample ${visibleIdOf(sampleId)}`);
      const more = missing.length > 5 ? ` and ${missing.length - 5} more` : "";
      return `Missing answers: ${lines.join("; ")}${more}.`;
    };

    const confidenceMessage = () =>
      !hasConfidence && !hasConfidenceComment
        ? "You must set the plot confidence and add a confidence comment before saving."
        : !hasConfidence
          ? "You must set the plot confidence before saving."
          : "You must add a confidence comment before saving.";

    if (currentPlot.flagged) {
      return true;
    } else if (inReviewMode) {
      if (!hasSamples) {
        showAlert(
          "Review Mode Alert",
          "The selected user has no samples to review. Select another user before saving."
        );
        return false;
      }
      if (!(noneAnswered || allAnswered)) {
        showAlert(
          "Review Mode Alert",
          "In review mode, plots can only be saved if all questions are answered or the answers are cleared. " +
            describeMissing()
        );
        return false;
      }
      // Answers were cleared: nothing to attach a confidence to.
      if (noneAnswered || !collectConfidence || confidenceComplete) return true;
      showAlert("Review Mode Alert", confidenceMessage());
      return false;
    } else if (!hasSamples) {
      showAlert(
        "Collection Alert",
        "The collection must have samples to be saved. Enter draw mode to add more samples."
      );
      return false;
    } else if (!allAnswered) {
      showAlert(
        "Collection Alert",
        "All required questions must be answered for every sample before saving. " + describeMissing()
      );
      return false;
    } else if (collectConfidence && !confidenceComplete) {
      showAlert("Collection Alert", confidenceMessage());
      return false;
    }
    return true;
  };

  const postValuesToDB = () => {
    if(!checkCanSave()) {
      return false;
    };
    if (currentPlot.flagged) {
      flagPlot();
    } else {
      savePlotAnswers();
    }
  };

  const toggleFlagged = () => setAppState(s => ({...s, currentPlot: {...s.currentPlot, flagged: !s.currentPlot.flagged}}));
  const collecting = Object.keys(currentPlot).length === 0;  
  return (
    <div className="sidebar-footer-buttons">
      {!collecting &&
       <button className="btn outline"
          style={{borderColor:"var(--Navy-Teal)", color: "var(--Navy-Teal)"}}
          onClick={clearAll}>
          Clear All
        </button>}
      {!collecting &&
       <button className="btn outline"
         style={{borderColor:"var(--Navy-Teal)", color: "var(--Navy-Teal)"}}
          onClick={toggleFlagged}>
          {currentPlot.flagged ? "Unflag Plot" : "Flag Plot"}
        </button>}
      <button className={!collecting ? "btn filled" : "btn outline"}
        onClick={() => setAppState(s => ({...s, showQuitModal: !s.showQuitModal}))}
      >Exit</button>
      {!collecting &&
       <button className="btn filled"
         style={{backgroundColor:"var(--Navy-Teal)"}}
          onClick={postValuesToDB}>
          Save & Continue
        </button>}
    </div>
  );
};

export const ImageryOptions = () => {
  const {
    mapConfig,
    currentPlot,
    currentProject,
    loadingImages,
    currentImagery,
    imageryList = [],
    imagery,
    unansweredColor,
  } = useAtomValue(stateAtom);
  const setAppState = useSetAtom(stateAtom);

  const [open, setOpen] = useState(true);
  const [enableGrid, setEnableGrid] = useState(false);

  const toggleUnansweredColor = () =>
    setAppState((s) => ({
      ...s,
      unansweredColor: s.unansweredColor === "white" ? "black" : "white",
    }));
  
  const setBaseMapSource = (id) => {
    const img = imageryList.find((i) => Number(i.id) === Number(id)) || null;
    setAppState((s) => ({
      ...s,
      currentImageryId: id,
      currentImagery: img,
    }));
  };

  const setImageryAttributes = (attrs) => {
    setAppState((s) => ({
      ...s,
      imageryAttributes: { ...(s.imageryAttributes || {}), ...(attrs || {}) },
    }));
  };

  const setImageryAttribution = (attr) => {
    setAppState((s) => ({
      ...s,
      imageryAttribution: attr,
    }));
  };

  const toggleGrid = () => {
    const next = !enableGrid;
    setEnableGrid(next);
    mercator.addGridLayer(mapConfig, next);
  };

  const extent = (() => {
    if (!(currentPlot?.id && currentProject?.id)) return [];
    const geom = currentPlot.plotGeom || "";
    if (geom.includes("Point")) {
      return mercator
        .getPlotPolygon(geom, currentProject.plotSize, currentProject.plotShape)
        .getExtent();
    }
    return mercator.parseGeoJson(geom, true).getExtent();
  })();

  const commonProps = {
    mapConfig,
    setImageryAttribution,
    setImageryAttributes,
    currentPlot,
    currentProjectBoundary: currentProject?.boundary,
    extent,
  };

  return (
    <SidebarCard
      title="Imagery Options"
      collapsible
      defaultOpen={open}
      infoText="Configure the imagery sources, visualization, and grid overlay"
    >
      {loadingImages && <h3 className="sq-muted">Loading imagery data...</h3>}

      {currentImagery.id && (
        <div className="sq-field">
          <select
            className="sq-select"
            id="base-map-source"
            name="base-map-source"
            onChange={(e) => setBaseMapSource(parseInt(e.target.value, 10))}
            value={currentImagery.id}
          >
            {imageryList.map((imagery) => (
              <option key={imagery.id} value={imagery.id}>
                {imagery.title}
              </option>
            ))}
          </select>
        </div>
      )}

      {currentImagery.id &&
        imageryList.map((imagery) => {
          const visible = currentImagery.id === imagery.id && open;
          if (!imagery.sourceConfig) return null;

          const propsForMenu = {
            ...commonProps,
            key: imagery.id,
            thisImageryId: imagery.id,
            sourceConfig: imagery.sourceConfig,
            visible,
          };

          const byType = {
            Planet: <PlanetMenu {...propsForMenu} />,
            PlanetDaily: <PlanetDailyMenu {...propsForMenu} />,
            PlanetTFO: <PlanetTFOMenu {...propsForMenu} />,
            SecureWatch: <SecureWatchMenu {...propsForMenu} />,
            Sentinel1: <SentinelMenu {...propsForMenu} />,
            Sentinel2: <SentinelMenu {...propsForMenu} />,
            GEEImage: <GEEImageMenu {...propsForMenu} />,
            GEEImageCollection: <GEEImageCollectionMenu {...propsForMenu} />,
          };

          return byType[imagery.sourceConfig.type] || null;
        })}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          columnGap: "16px",
          marginTop: '5px',
        }}
      >
        <div className="sidebar-mode">
          <label className="sidebar-switch" style={{ marginBottom: "0px" }}>
            <input
              type="checkbox"
              checked={enableGrid}
              onChange={toggleGrid}
            />
            <span className="sidebar-slider round"></span>
          </label>
          <span className="mode-label" style={{ whiteSpace: "nowrap" }}>
            Map grid
          </span>
        </div>

        <div className="sidebar-mode">
          <label className="sidebar-switch" style={{ marginBottom: "0px" }}>
            <input
              type="checkbox"
              checked={unansweredColor === "white"}
              onChange={toggleUnansweredColor}
            />
            <span className="sidebar-slider round"></span>
          </label>
          <span className="mode-label" style={{ whiteSpace: "nowrap" }}>
            Unanswered color: {unansweredColor}
          </span>
        </div>
      </div>
    </SidebarCard>
  );
};
