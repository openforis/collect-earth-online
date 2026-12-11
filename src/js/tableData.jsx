export const customStyles = {
  headCells: {
    style: {
      backgroundColor: "#f0f2f1",
      fontWeight: 600,
      fontSize: "0.9rem",
      "& .rdt_TableCol_Sortable > div": { whiteSpace: "normal" },
    },
  },
  rows: {
    style: {
      minHeight: "48px",
      "&:hover": { backgroundColor: "#f7f9f8" },
    },
  },
};


export const projectConditionalRowStyles = [
  {
    when: row => row.disagreement > 20.0,
    style: {
      backgroundColor: "rgba(242, 38, 19, 0.9)",
      color: "white",
      "&:hover": {
	cursor: "pointer",
      },
    },
  },
];

export const projectStatsColumns =  [
  {
    name: "Plot ID",
    selector: row => row.plot_id,
    sortable: true,
    reorder: true,
  },
  {
    name: "Confidence",
    selector: row => row.avg_confidence,
    sortable: true,
    reorder: true,
  },
  {
    name: "Flagged",
    selector: row => (row.num_flags ? row.num_flags : "false"),
    sortable: true,
    reorder: true,
  },
  {
    name: "Disagreement",
    selector: row => parseFloat(row.disagreement.toFixed(2)),
    sortable: true,
    reorder: true,
  },
];

const handleCopyToClipboard = (text) => {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      alert("Copied to clipboard!");
    }).catch((err) => {
      console.error("Failed to copy to clipboard");
    });
  } else {
    const textArea = document.createElement("textarea");
    textArea.value = text;
    document.body.appendChild(textArea);
    textArea.select();
    try {
      document.execCommand("copy");
    } catch (err) {
      console.error("Fallback failed: ", err);
    }
    document.body.removeChild(textArea);
  }
};


export const plotConditionalRowStyles = [
  {
    when: row => row.disagreement,
    style: {
      boxShadow: "inset 4px 0 0 var(--Primary-Red)",
      backgroundColor: "rgba(198, 40, 40, 0.06)",
    },
  },
];

const JsonCell = ({ row }) => {
  return (
    <div
      onClick={() => handleCopyToClipboard(row.answers)}
      style={{
        width: 0,
        flexGrow: 1,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
        cursor: "pointer",
        color: "var(--Navy-Teal)",
      }}
      title="Click to copy answers JSON"
    >
      <pre style={{ display: "inline", margin: 0 }}>
        {row.answers}
      </pre>
    </div>
  );
};

export const plotStatsColumns = [
  {
    name: "Sample ID",
    selector: row => row.visibleId,
    sortable: true,
    reorder: true,
    minWidth: "120px",
  },
  {
    name: "Interpreter",
    selector: row => row.userEmail,
    sortable: true,
    reorder: true,
    grow: 2,
    minWidth: "180px",
  },
  {
    name: "Flagged",
    selector: row => row.flagged ? row.flagged : "false",
    sortable: true,
    reorder: true,
    minWidth: "110px",
  },
  {
    name: "Confidence",
    selector: row => row.confidence ? row.confidence : 100,
    sortable: true,
    reorder: true,
    minWidth: "130px",
  },
  {
    name: "Answers",
    cell: row => <JsonCell row={row} />,
    sortable: false,
    reorder: false,
    grow: 2,
  }
]


export const userStatsColumns = [
  {
    name: "Interpreter",
    selector: row => row.email,
    sortable: true,
    reorder: true,
    grow: 2,
    minWidth: "180px",
  },
  {
    name: "Analyzed",
    selector: row => row.analyzed,
    sortable: true,
    reorder: true,
    minWidth: "115px",
  },

  {
    name: "Flagged",
    selector: row => row.flagged ? row.flagged : 0,
    sortable: true,
    reorder: true,
    minWidth: "110px",
  },

  {
    name: "Analysis Time",
    selector: row => row.analysisTime,
    sortable: true,
    reorder: true,
    minWidth: "115px",
  },
  {
    name: "Total Disagreement",
    selector: row => row.disagreement ? row.disagreement : 0,
    sortable: true,
    reorder: true,
    minWidth: "150px",
  },
]
