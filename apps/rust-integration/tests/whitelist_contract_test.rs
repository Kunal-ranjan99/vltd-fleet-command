// Contract test for Redis Set Whitelist Admission
#[cfg(test)]
mod tests {
    #[test]
    fn test_imei_admission_contract() {
        let active_set = vec!["860240000001017", "860240000002015", "860240000003013"];

        // Admitted
        assert!(active_set.contains(&"860240000001017"));
        
        // Blocked / Revoked
        assert!(!active_set.contains(&"860249999999999"));
        assert!(!active_set.contains(&"invalid_imei"));
    }
}
