package com.tradevault.repository;

import com.tradevault.entity.ExportBillDocument;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ExportBillDocumentRepository extends JpaRepository<ExportBillDocument, Long> {
    List<ExportBillDocument> findByExportBillId(Long exportBillId);
    List<ExportBillDocument> findByExportBillClientId(Long clientId);
}
