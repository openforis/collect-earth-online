import React, { useMemo, useState, useEffect } from "react";
import DataTable from "react-data-table-component";

import { BulkActions } from "../components/BulkActions";
import SvgIcon from "../components/svg/SvgIcon";
import { imageryOptions } from "../imagery/imageryOptions";
import { fetchTfoMosaicsForToken, tfoLabel } from "../imagery/tfo";
import Modal from "../components/Modal";

import "../../css/institution.css";

export const ImageryTab = ({
  imageryList = [],
  editImagery,
  deleteImagery,
  getImageryList,
  isAdmin,
  institutionId,
}) => {
  const [selectedRows, setSelectedRows] = useState([]);
  const [filterText, setFilterText] = useState("");
  const [showNewImagery, setShowNewImagery] = useState(false);
  const [imageryToEdit, setImageryToEdit] = useState({ id: -1 });
  const bulkDescription = `Public Institution Imagery is visible to all CEO users who
can view the project. Private Institution Imagery is visible only to institution members, regardless
of project visibility`;
  const visibilityOptions = [
    { value: "private", label: "Private Institution Imagery" },
    { value: "public", label: "Public Institution Imagery" },
  ];

  const filteredImagery = useMemo(() => {
    const lower = filterText.toLowerCase();
    return imageryList.filter((img) => img.title?.toLowerCase().includes(lower));
  }, [imageryList, filterText]);

  const handleOpenNewImagery = (imagery = { id: -1 }) => {
    setImageryToEdit(imagery);
    setShowNewImagery(true);
  };

  const handleCloseNewImagery = () => {
    setImageryToEdit({ id: -1 });
    setShowNewImagery(false);
  };

  const columns = useMemo(
    () => [
      {
        name: "Visibility",
        width: "120px",
        selector: (row) => row.visibility || "—",
        sortable: true,
        grow: 0.8,
      },
      {
        name: "Title",
//        width: "360px",
        selector: (row) => row.title,
        sortable: true,
        sortFunction: (rowA, rowB) => {
          const a = rowA.title?.toLowerCase() || "";
          const b = rowB.title?.toLowerCase() || "";
          return a.localeCompare(b);
        },
        cell: (row) => (
          <span style={{ color: "var(--Navy-Teal)", fontWeight: 600 }}>{row.title}</span>
        ),
      },
      {
        name: "Created Date",
        width: "240px",
        selector: (row) => row.createdDate || row.createDate || "—",
        sortable: true,
        grow: 1.2,
      },
      ...(isAdmin
        ? [
            {
              name: "Actions",
              width: "120px",
              cell: (row) =>
                row.visibility === "platform" ? null : (
                  <button
                    style={{
                      border: "1px solid #3D7F7A",
                      color: "#3D7F7A",
                      background: "white",
                      borderRadius: "4px",
                      padding: "4px 10px",
                      cursor: "pointer",
                      fontWeight: 500,
                    }}
                    onClick={() => handleOpenNewImagery(row)}
                  >
                    Edit
                  </button>
                ),
              ignoreRowClick: true,
              allowOverflow: true,
              button: true,
            },
          ]
        : []),
    ],
    [isAdmin]
  );

  const customStyles = {
    responsiveWrapper: { style: { transform: "rotateX(180deg)" } },
    tableWrapper: { style: { transform: "rotateX(180deg)" } },
    headCells: {
      style: {
        backgroundColor: "#f0f2f1",
        fontWeight: 600,
        fontSize: "0.9rem",
      },
    },
    rows: {
      style: {
        minHeight: "48px",
        "&:hover": { backgroundColor: "#f7f9f8" },
      },
    },
  };

  const handleDelete = () => {
    if (selectedRows.length === 0) return;
    deleteImagery(selectedRows.map((r) => r.imagery_uid || r.id));
  };

  return (
    <div className="tab-container">
      <div
        className="tab-header"
      >
        <h2 className="tab-title">
          Imagery ({imageryList.length})
        </h2>

        {isAdmin && (
          <button
            className="filled-button"
            onClick={() => handleOpenNewImagery()}
          >
            <SvgIcon icon="plus" size="1rem" />
            Add New Imagery
          </button>
        )}
      </div>

      <div className="tab-filter">
        <input
          type="text"
          placeholder="Search imagery"
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
        />
      </div>

      {isAdmin && (
        <BulkActions
          isAdmin={isAdmin}
          visibilityOptions={visibilityOptions}
          showDownload={false}
          onChangeVisibility={editImagery}
          onDelete={handleDelete}
          selectedRows={selectedRows}
          description={bulkDescription}
        />
      )}

      <DataTable
        columns={columns}
        data={filteredImagery}
        selectableRows
        onSelectedRowsChange={({ selectedRows }) => setSelectedRows(selectedRows)}
        selectableRowDisabled={(row) => row.visibility === "platform"}
        pagination
        paginationPerPage={100}
        paginationRowsPerPageOptions={[25, 50, 100, 250]}
        highlightOnHover
        customStyles={customStyles}
        noDataComponent="No imagery found."
        sortIcon={<SvgIcon icon="downCaret" size="0.9rem" />}
      />

      {showNewImagery && (
        <NewImagery
          institutionId={institutionId}
          imageryToEdit={imageryToEdit}
          getImageryList={getImageryList}
          onClose={handleCloseNewImagery}
        />
      )}
    </div>
  );
};


export const NewImagery = ({
  institutionId,
  imageryToEdit,
  getImageryList,
  onClose,
}) => {
  const [tfoMosaics, setTfoMosaics] = useState([]);
  const [tfoError, setTfoError] = useState(null);
  const [selectedType, setSelectedType] = useState(0);
  const [imageryTitle, setImageryTitle] = useState("");
  const [imageryAttribution, setImageryAttribution] = useState("");
  const [imageryParams, setImageryParams] = useState({});
  const [isProxied, setIsProxied] = useState(false);
  const [addToAllProjects, setAddToAllProjects] = useState(false);
  const [modal, setModal] = useState(null);

  const isNewImagery = imageryToEdit.id === -1;

  const getImageryParams = (type, params) => {
    if (type === "GeoServer") {
      const {
        geoserverUrl,
        geoserverParams: { LAYERS, ...cleanParams },
      } = params;
      return { geoserverUrl, LAYERS, geoserverParams: JSON.stringify(cleanParams) };
    } else if (type === "SecureWatch") {
      const {
        geoserverParams: { CONNECTID },
        startDate,
        endDate,
        baseUrl,
      } = params;
      return { connectid: CONNECTID, startDate, endDate, baseUrl };
    }
    return params;
  };

  const sanitizeParams = (typeIndex, params) => {
    const sanitized = { ...params };
    imageryOptions[typeIndex].params.forEach((p) => {
      if (p.sanitizer) sanitized[p.key] = p.sanitizer(sanitized[p.key]);
    });
    return sanitized;
  };

  const validateParams = (typeIndex, params) => {
    const paramErrors = imageryOptions[typeIndex].params.map(
      (p) =>
      (p.required !== false &&
       (!params[p.key] || params[p.key].length === 0) &&
       `${p.display} is required.`) ||
        (p.validator && p.validator(params[p.key]))
    );
    const imageryError =
          imageryOptions[typeIndex].validator && imageryOptions[typeIndex].validator(params);
    return [...paramErrors, imageryError].filter(Boolean);
  };

  const stackParams = (params) => {
    try {
      const imageryParams = imageryOptions[selectedType].params;
      return Object.keys(params)
        .sort((a) => (imageryParams.find((p) => p.key === a).parent ? 1 : -1))
        .reduce(
          (a, c) => {
            const parentStr = imageryParams.find((p) => p.key === c).parent;
            if (parentStr) {
              const parentObj = JSON.parse(a[parentStr] || "{}");
              return { ...a, [parentStr]: { ...parentObj, [c]: params[c] } };
            } else {
              return { ...a, [c]: params[c] };
            }
          },
          { type: imageryOptions[selectedType].type }
        );
    } catch {
      return {};
    }
  };

  const buildSecureWatch = (sourceConfig) => {
    if (sourceConfig.type === "SecureWatch") {
      sourceConfig.geoserverUrl = `${sourceConfig.baseUrl}/mapservice/wmsaccess`;
      sourceConfig.geoserverParams = {
        VERSION: "1.1.1",
        STYLES: "",
        LAYERS: "DigitalGlobe:Imagery",
        CONNECTID: sourceConfig.connectid,
      };
      delete sourceConfig.connectid;
    }
    return sourceConfig;
  };

  const getImageryAttribution = (type) =>
        type === "BingMaps"
        ? "Bing Maps API: Aerial | © Microsoft Corporation"
        : type.includes("Planet")
        ? "Planet Labs Global Mosaic | © Planet Labs, Inc"
        : type === "SecureWatch"
        ? "SecureWatch Imagery | © Maxar Technologies Inc."
        : ["Sentinel1", "Sentinel2", "DynamicWorld"].includes(type) || type.includes("GEE")
        ? "Google Earth Engine | © Google LLC"
        : type.includes("MapBox")
        ? "© Mapbox"
        : type === "OSM"
        ? "Open Street Map"
        : "";

  const imageryTypeChangeHandler = (val) => {
    const { type, params, defaultProxy } = imageryOptions[val];
    const defaultState = params.reduce(
      (acc, cur) => ({
        ...acc,
        [cur.key]: cur.type === "select" ? cur.options[0].value : "",
      }),
      {}
    );
    setSelectedType(val);
    setImageryAttribution(getImageryAttribution(type));
    setIsProxied(defaultProxy);
    setImageryParams(defaultState);
  };

  const setImageryToEdit = () => {
    const { title, attribution, isProxied, sourceConfig } = imageryToEdit;
    const { type, ...params } = sourceConfig;
    const typeIndex = imageryOptions.findIndex((io) => io.type === type);
    setSelectedType(typeIndex);
    setImageryTitle(title);
    setImageryAttribution(attribution);
    setIsProxied(isProxied);
    setImageryParams(getImageryParams(type, params));
  };

  useEffect(() => {
    if (imageryToEdit.id !== -1) setImageryToEdit();
    else imageryTypeChangeHandler(0);
  }, []);

  const tfoToken = (imageryParams.accessToken || "").trim();

  useEffect(() => {
    if (imageryOptions[selectedType]?.type !== "PlanetTFO" || !tfoToken) {
      setTfoMosaics([]);
      setTfoError(null);
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      fetchTfoMosaicsForToken(tfoToken)
        .then((mosaics) => {
          if (cancelled) return;
          setTfoMosaics(mosaics);
          setTfoError(null);
        })
        .catch((error) => {
          if (cancelled) return;
          setTfoMosaics([]);
          setTfoError(error.message);
        });
    }, 600);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [selectedType, tfoToken]);

  const formInput = (title, type, value, callback, required = false) => (
    <div className="mb-3">
      <label className="form-label">
        {title} {required && <span style={{ color: "red" }}>*</span>}
      </label>
      <input
        autoFocus={title === "Title"}
        type={type}
        className="form-control"
        value={value || ""}
        onChange={(e) => callback(e.target.value)}
        placeholder="Enter"
      />
    </div>
  );

  const formTemplate = (o) => (
    <div key={o.key} className="mb-3">
      <label className="form-label">
        {o.display} {o.required !== false && <span style={{ color: "red" }}>*</span>}
      </label>
      {o.type === "textarea" || o.type === "JSON" ? (
        <textarea
          className="form-control"
          value={imageryParams[o.key] || ""}
          onChange={(e) => setImageryParams((prev) => ({ ...prev, [o.key]: e.target.value }))}
          placeholder="Enter"
          {...o.options}
        />
      ) : o.type === "select" ? (
        <select
          className="form-control"
          disabled={o.disabled}
          value={imageryParams[o.key] || ""}
          onChange={(e) => setImageryParams((prev) => ({ ...prev, [o.key]: e.target.value }))}
        >
          {o.options.map((el) => (
            <option key={el.value} value={el.value}>
              {el.label}
            </option>
          ))}
        </select>
      ) : (
        <input
          type={o.type || "text"}
          className="form-control"
          value={imageryParams[o.key] || ""}
          onChange={(e) => setImageryParams((prev) => ({ ...prev, [o.key]: e.target.value }))}
          placeholder="Enter"
          {...o.options}
        />
      )}
    </div>
  );

  const uploadCustomImagery = (isNew) => {
    const sanitized = sanitizeParams(selectedType, imageryParams);
    const messages = validateParams(selectedType, sanitized);

    if (messages.length > 0) {
      setModal({
        alert: { alertType: "Imagery Upload", alertMessage: messages.join(", ") },
      });
      return;
    }
    const sourceConfig = buildSecureWatch(stackParams(sanitized));
    if (imageryTitle.length === 0 || (imageryAttribution.length === 0 && selectedType !== "14")) {
      setModal({
        alert: {
          alertType: "Imagery Upload Error",
          alertMessage: "You must include a title and attribution.",
        },
      });
      return;
    }

    fetch(isNew ? "/add-institution-imagery" : "/update-institution-imagery", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        institutionId,
        imageryId: imageryToEdit.id,
        imageryTitle,
        imageryAttribution,
        isProxied,
        addToAllProjects,
        sourceConfig,
      }),
    }).then((response) => {
      if (response.ok) {
        getImageryList();
        onClose();
      } else {
        console.error(response);
        setModal({
          alert: {
            alertType: "Imagery Upload Error",
            alertMessage: "Error uploading imagery data. See console for details.",
          },
        });
      }
    });
  };

  const { type, params, optionalProxy } = imageryOptions[selectedType];

  const withTfoMosaics = (param) => {
    const saved = imageryParams[param.key];
    const savedOption =
      saved && saved !== "newest" && !tfoMosaics.includes(saved)
        ? [{ label: tfoLabel(saved), value: saved }]
        : [];
    if (tfoMosaics.length === 0) {
      return {
        ...param,
        disabled: true,
        options: savedOption.length
          ? savedOption
          : [{ label: "Enter a valid access token to choose a mosaic", value: "newest" }],
      };
    }
    return {
      ...param,
      options: [
        ...param.options,
        ...tfoMosaics.map((mosaic) => ({ label: tfoLabel(mosaic), value: mosaic })),
        ...savedOption,
      ],
    };
  };
  const displayParams =
        type === "PlanetTFO"
        ? params.map((param) => (param.key === "time" ? withTfoMosaics(param) : param))
        : params;

  return (
    <Modal
      title={isNewImagery ? "Add New Imagery" : "Edit Imagery"}
      closeText="Cancel"
      confirmText={isNewImagery ? "Add Imagery" : "Save Changes"}
      onClose={onClose}
      onConfirm={() => uploadCustomImagery(isNewImagery)}
    >
      <div className="p-2">
        <div className="mb-3">
          <label className="form-label">
            Select Type <span style={{ color: "red" }}>*</span>
          </label>
          <select
            className="form-control"
            disabled={!isNewImagery}
            onChange={(e) => imageryTypeChangeHandler(parseInt(e.target.value))}
            value={selectedType}
          >
            {imageryOptions.map((o, i) => (
              <option key={i} value={i}>
                {o.label || o.type}
              </option>
            ))}
          </select>
        </div>

        {formInput("Title", "text", imageryTitle, setImageryTitle, true)}

        {["GeoServer", "xyz", "WMTS"].includes(type) &&
         formInput("Attribution", "text", imageryAttribution, setImageryAttribution, true)}

        {displayParams.map((o) => formTemplate(o))}

        {type === "PlanetTFO" && (
          <div className="mb-3" style={{ fontSize: ".85em" }}>
            Mosaics are listed using the access token entered above.
            {tfoError && <div style={{ color: "red" }}>{tfoError}</div>}
          </div>
        )}

        {optionalProxy && (
          <div className="form-check mb-3">
            <input
              type="checkbox"
              className="form-check-input"
              id="proxy"
              checked={isProxied}
              onChange={() => setIsProxied(!isProxied)}
            />
            <label htmlFor="proxy" className="form-check-label">
              Proxy Imagery
            </label>
          </div>
        )}

        <div className="form-check mb-3">
          <input
            type="checkbox"
            className="form-check-input"
            id="addToAll"
            checked={addToAllProjects}
            onChange={() => setAddToAllProjects(!addToAllProjects)}
          />
          <label htmlFor="addToAll" className="form-check-label">
            Add Imagery to All Projects When Saving
          </label>
        </div>
      </div>
    </Modal>
  );
};
