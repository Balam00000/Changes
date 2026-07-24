package com.tradevault.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;
import com.tradevault.entity.enums.DocumentReviewStatus;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import lombok.*;

@Entity
@Table(name = "export_bill_documents")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class ExportBillDocument {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "export_bill_id", nullable = false)
    private ExportBill exportBill;

    @Column(name = "file_path", length = 500)
    private String filePath;

    @Lob
    @Basic(fetch = FetchType.LAZY)
    @Column(name = "file_data", columnDefinition = "LONGBLOB")
    @com.fasterxml.jackson.annotation.JsonIgnore
    private byte[] fileData;

    @Column(name = "file_name", nullable = false, length = 255)
    private String fileName;

    @Column(name = "document_type", nullable = false, length = 100)
    private String documentType;

    @Column(name = "uploaded_by", nullable = false, length = 100)
    private String uploadedBy;

    @Column(name = "uploaded_date", nullable = false)
    private LocalDateTime uploadedDate = LocalDateTime.now();

    @Column(name = "file_size")
    private Long fileSize;


    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "review_status", length = 30)
    private DocumentReviewStatus reviewStatus = DocumentReviewStatus.PENDING;

    // Review Checklist Flags
    @Column(name = "invoice_verified")
    private Boolean invoiceVerified = false;

    @Column(name = "packing_list_verified")
    private Boolean packingListVerified = false;

    @Column(name = "bill_of_lading_verified")
    private Boolean billOfLadingVerified = false;

    @Column(name = "amount_verified")
    private Boolean amountVerified = false;

    @Column(name = "beneficiary_verified")
    private Boolean beneficiaryVerified = false;

    @Column(name = "signature_verified")
    private Boolean signatureVerified = false;

    @Column(name = "remarks", columnDefinition = "TEXT")
    private String remarks;

    @Column(name = "collection_status", length = 30)
    private String collectionStatus = "SENT";
}
