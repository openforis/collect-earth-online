import React, { useMemo, useState } from "react";
import { useAtom } from "jotai";
import DataTable from "react-data-table-component";
import { BulkActions } from "../components/BulkActions";
import SvgIcon from "../components/svg/SvgIcon";
import Modal from "../components/Modal";
import { institutionPageAtom } from "../state/institutionPage";

import "../../css/institution.css";

export const UsersTab = ({
  usersList = [],
  editUsersBulk,
  addUsersBulk,
  getUserStats,
  isAdmin,
  showRequestMembership,
  requestMembership,
}) => {
  const [selectedRows, setSelectedRows] = useState([]);
  const [filterText, setFilterText] = useState("");
  const [showAddUsers, setShowAddUsers] = useState(false);

  const filteredUsers = useMemo(() => {
    const lower = filterText.toLowerCase();
    return usersList.filter((u) => u.email?.toLowerCase().includes(lower));
  }, [usersList, filterText]);

  const columns = useMemo(
    () => [
      {
        name: "Email",
        selector: (row) => row.email,
        sortable: true,
        grow: 2,
        cell: (row) => (
          <span style={{ color: "var(--Navy-Teal)", fontWeight: 500 }}>{row.email}</span>
        ),
      },
      {
        name: "Role",
        selector: (row) => row.institutionRole || "—",
        sortable: true,
        width: "120px",
        grow: 1,
        cell: (row) => (
          <span style={{ textTransform: "capitalize" }}>
            {row.institutionRole}
          </span>
        ),
      },
      {
        omit: !isAdmin,
        name: "Actions",
        width: "120px",
        cell: (row) => (
          <button
            className="outlined-btn"
            onClick={() => getUserStats(row)}
          >
            View User Stats
          </button>
        ),
        ignoreRowClick: true,
        allowOverflow: true,
        button: true,
      },
    ],
    [isAdmin, getUserStats]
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

  const handleRemove = () => {
    if (selectedRows.length === 0) return;
    editUsersBulk(selectedRows.map((r) => r.id), "not-member");
  };

  return (
    <div className="tab-container">
      <div className="tab-header">
        <h2 className="tab-title">
          Users ({usersList.length})
        </h2>

        <div className="tab-header-actions" style={{ display: 'flex', gap: '1rem' }}>
          {showRequestMembership && (
            <button
              className="filled-button"
              onClick={requestMembership}
            >
              Request Membership
            </button>
          )}

          {isAdmin && (
            <button
              className="filled-button"
              onClick={() => setShowAddUsers(true)}
            >
              <SvgIcon icon="plus" size="1rem" />
              Add User
            </button>
          )}
        </div>
      </div>

      <div className="tab-filter">
        <input
          type="text"
          placeholder="Search by email"
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
        />
      </div>

      {isAdmin && (
        <BulkActions
          isAdmin={isAdmin}
          showDownload={false}
          buttonText={"Change Role"}
          visibilityOptions={["admin", "member"]}
          onChangeVisibility={editUsersBulk}
          onDelete={handleRemove}
          selectedRows={selectedRows}
        />
      )}

      <DataTable
        columns={columns}
        data={filteredUsers}
        selectableRows
        onSelectedRowsChange={({ selectedRows }) => setSelectedRows(selectedRows)}
        pagination
        paginationPerPage={100}
        paginationRowsPerPageOptions={[25, 50, 100, 250]}
        highlightOnHover
        customStyles={customStyles}
        noDataComponent="No users found."
        sortIcon={<SvgIcon icon="downCaret" size="0.9rem" />}
      />

      {showAddUsers && (
        <AddUsersModal
          onClose={() => setShowAddUsers(false)}
          onAdd={(rows) => addUsersBulk(rows)}
        />
      )}

      <UserStatsModal />
    </div>
  );
};

const pluralize = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

const formatSpeed = (seconds) => {
  if (!seconds) return "--";
  return seconds >= 60
    ? `${(seconds / 60).toFixed(2)} mins/plot`
    : `${seconds} secs/plot`;
};

const StatsLine = ({ label, value }) => (
  <div className="user-stats-line">
    <span className="user-stats-label">{label}:</span>
    <span className="user-stats-value">{value}</span>
  </div>
);

export const UserStatsModal = () => {
  const [{ userStats }, setState] = useAtom(institutionPageAtom);

  if (!userStats) return null;

  const { stats } = userStats;
  const closeModal = () => setState((s) => ({ ...s, userStats: null }));

  return (
    <Modal
      title="Project / User Stats"
      className="user-stats-modal"
      closeText=""
      confirmText="Close"
      onClose={closeModal}
      onConfirm={closeModal}
    >
      {stats ? <UserStatsContent stats={stats} /> : <p>Loading user stats...</p>}
    </Modal>
  );
};

const UserStatsContent = ({ stats }) => {
  const totalProjects = stats.totalProjects || 0;
  const totalPlots = stats.totalPlots || 0;
  const perProject = stats.perProject || [];
  const plotsPerProject = totalProjects ? Number((totalPlots / totalProjects).toFixed(1)) : 0;

  return (
    <div className="user-stats">
      <h6 className="user-stats-heading">Project Total Stats</h6>
      <StatsLine label="Projects Worked" value={pluralize(totalProjects, "Project")} />
      <StatsLine label="Plots Completed" value={pluralize(totalPlots, "Plot")} />
      <StatsLine label="Average Analysis Duration" value={formatSpeed(stats.averageTime)} />
      <StatsLine label="Average Plots per Project" value={pluralize(plotsPerProject, "Plot")} />

      <h6 className="user-stats-heading">User Stats</h6>
      <table className="user-stats-table">
        <thead>
          <tr>
            <th>Project Name</th>
            <th>Project No.</th>
            <th>Total Plots</th>
            <th>Speed</th>
          </tr>
        </thead>
        <tbody>
          {perProject.length === 0 ? (
            <tr>
              <td colSpan={4}>No plots collected in this institution's projects.</td>
            </tr>
          ) : (
            perProject.map((project) => (
              <tr key={project.id}>
                <td>{project.name}</td>
                <td>#{project.id}</td>
                <td>{pluralize(project.plotCount, "Plot")}</td>
                <td>{formatSpeed(project.analysisAverage)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
};

export const AddUsersModal = ({ onClose, onAdd }) => {
  const [rows, setRows] = useState([
    { email: "", role: "admin" },
  ]);

  const addRow = () =>
    setRows((prev) => [...prev, { email: "", role: "admin" }]);

  const updateRow = (index, key, value) =>
    setRows((prev) =>
      prev.map((row, i) =>
        i === index ? { ...row, [key]: value } : row
      )
    );

  const deleteRow = (index) =>
    setRows((prev) => prev.filter((_, i) => i !== index));

  const handleConfirm = () => {
    onAdd(rows);
    onClose();
  };

  return (
    <Modal
      title="Add Users"
      closeText="Cancel"
      confirmText="Add Users"
      onClose={onClose}
      onConfirm={handleConfirm}
    >
      <div className="add-users-container">
        {rows.map((row, i) => (
          <div key={i} className="add-users-row">
            <div>
              <label className="form-label">
                Email Address <span className="required">*</span>
              </label>
              <input
                type="email"
                className="form-control"
                placeholder="Enter"
                value={row.email}
                onChange={(e) => updateRow(i, "email", e.target.value)}
              />
            </div>

            <div>
              <label className="form-label">
                Role <span className="required">*</span>
              </label>
              <select
                className="form-control"
                value={row.role}
                onChange={(e) => updateRow(i, "role", e.target.value)}
              >
                <option value="admin">Admin</option>
                <option value="member">Member</option>
              </select>
            </div>

            {rows.length > 1 && (
              <button
                className="remove-user-btn"
                onClick={() => deleteRow(i)}
              >
                <SvgIcon icon="trash" size="1rem" color="#C62828" />
              </button>
            )}
          </div>
        ))}

        <button className="add-user-btn" onClick={addRow}>
          <SvgIcon icon="plus" size="1rem" />
          Add User
        </button>
      </div>
    </Modal>
  );
};
