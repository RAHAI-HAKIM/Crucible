import json
from decimal import Decimal

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import override_settings

from apps.core.models import Setting
from apps.core.settings_registry import REGISTRY
from apps.inspections import sampling
from apps.inspections.sampling import SamplingError, load_table, plan_for

TABLE_ID = "interim-mil-std-105e-v1"


@pytest.fixture
def table():
    return load_table(TABLE_ID)


def iso(table, lot, level="II", aql="1.0"):
    return plan_for(rule="ISO_2859_1", lot_size=lot, inspection_level=level, aql=Decimal(aql), table=table)


class TestTable:
    def test_metadata_marks_it_unverified(self, table):
        assert table.verified is False
        assert table.standard == "ISO 2859-1 (table not verified)"
        assert table.edition == "Interim: MIL-STD-105E values"
        assert table.table_reference == "MIL-STD-105E Table I and II-A, transcription v1"
        assert table.checksum == sampling.TABLE_CHECKSUMS[TABLE_ID]

    def test_structure_is_consistent(self, table):
        assert sampling.check_structure(table) == []

    def test_edited_file_is_refused(self, tmp_path, monkeypatch, table):
        data = json.loads((sampling.TABLE_DIR / f"{TABLE_ID}.json").read_text())
        data["verified"] = True  # "verifying" a table in place must not work
        (tmp_path / f"{TABLE_ID}.json").write_text(json.dumps(data))
        monkeypatch.setattr(sampling, "TABLE_DIR", tmp_path)
        load_table.cache_clear()
        try:
            with pytest.raises(SamplingError) as exc:
                load_table(TABLE_ID)
            assert exc.value.error_code == "sampling_table_checksum"
        finally:
            load_table.cache_clear()

    def test_unknown_table(self):
        with pytest.raises(SamplingError):
            load_table("iso-2859-1-2026")


class TestCodeLetters:
    @pytest.mark.parametrize(
        ("lot", "level", "letter"),
        [
            (2, "II", "A"),
            (8, "III", "B"),
            (15, "II", "B"),
            (500, "II", "H"),
            (501, "II", "J"),
            (1200, "I", "G"),
            (3200, "II", "K"),
            (10000, "II", "L"),
            (35000, "III", "N"),
            (500001, "II", "Q"),
            (500001, "III", "R"),
            (1000, "S1", "C"),
            (1000, "S4", "F"),
        ],
    )
    def test_table_i(self, table, lot, level, letter):
        assert sampling.code_letter(table, lot, level) == letter

    def test_lot_below_range(self, table):
        with pytest.raises(SamplingError):
            iso(table, 1)


class TestTableIIA:
    @pytest.mark.parametrize(
        ("lot", "aql", "letter", "n", "ac", "re"),
        [
            (500, "2.5", "H", 50, 3, 4),  # lot 281-500, level II
            (500, "1.0", "H", 50, 1, 2),
            (1000, "1.0", "J", 80, 2, 3),
            (1000, "2.5", "J", 80, 5, 6),
            (1000, "4.0", "J", 80, 7, 8),
            (3000, "1.0", "K", 125, 3, 4),
            (5000, "2.5", "L", 200, 10, 11),
            (5000, "0.065", "L", 200, 0, 1),
        ],
    )
    def test_direct_cells(self, table, lot, aql, letter, n, ac, re):
        p = iso(table, lot, aql=aql)
        assert (p.code_letter, p.sample_size, p.acceptance_number, p.rejection_number) == (letter, n, ac, re)
        assert p.table_code_letter == letter

    def test_down_arrow_uses_the_row_below_and_its_sample_size(self, table):
        p = iso(table, 500, aql="0.65")  # H at 0.65 points down to J: n = 80, Ac 1, Re 2
        assert (p.code_letter, p.table_code_letter, p.sample_size, p.acceptance_number) == ("H", "J", 80, 1)

    def test_up_arrow_uses_the_row_above(self, table):
        p = iso(table, 500, aql="0.40")  # H at 0.40 points up to G: n = 32, Ac 0, Re 1
        assert (p.table_code_letter, p.sample_size, p.acceptance_number, p.rejection_number) == ("G", 32, 0, 1)

    def test_sample_larger_than_lot_means_100_percent(self, table):
        p = iso(table, 10, aql="1.0")  # B -> arrows down to E (n = 13) > lot of 10
        assert p.sample_size == 10 and p.hundred_percent is True

    def test_snapshot_carries_table_identity(self, table):
        p = iso(table, 500)
        assert p.table_id == TABLE_ID and p.table_verified is False and p.table_checksum == table.checksum
        assert p.edition == "Interim: MIL-STD-105E values"

    def test_untranscribed_aql_column_is_refused(self, table):
        with pytest.raises(SamplingError) as exc:
            iso(table, 500, aql="25")
        assert exc.value.error_code == "sampling_aql_not_in_table"

    def test_untranscribed_cell_is_refused(self, table):
        with pytest.raises(SamplingError) as exc:
            iso(table, 5, level="I", aql="10")  # row A at AQL 10 is left null
        assert exc.value.error_code == "sampling_cell_missing"

    def test_non_preferred_aql(self, table):
        with pytest.raises(SamplingError):
            iso(table, 500, aql="3.0")

    def test_pure_function(self, table):
        assert iso(table, 1234, aql="1.5") == iso(table, 1234, aql="1.5")


class TestOtherRules:
    def test_fixed(self):
        p = plan_for(rule="FIXED", lot_size=100, fixed_sample_size=8, fixed_acceptance_number=1)
        assert (p.sample_size, p.acceptance_number, p.rejection_number) == (8, 1, 2)

    def test_fixed_capped_at_lot(self):
        assert plan_for(rule="FIXED", lot_size=5, fixed_sample_size=8, fixed_acceptance_number=0).sample_size == 5

    def test_fixed_without_acceptance_number_is_refused(self):
        with pytest.raises(SamplingError):
            plan_for(rule="FIXED", lot_size=100, fixed_sample_size=8)

    def test_hundred_percent(self):
        p = plan_for(rule="HUNDRED_PERCENT", lot_size=37)
        assert (p.sample_size, p.acceptance_number, p.rejection_number) == (37, 0, 1)


class TestProductionRestriction:
    """Decision 4: the unverified table is for dev, test and demo only, with no bypass."""

    @pytest.mark.parametrize("mode", ["dev", "test", "demo"])
    def test_allowed_modes(self, table, mode):
        sampling.assert_table_permitted(table, mode)

    def test_prod_refuses(self, table):
        with pytest.raises(sampling.Conflict) as exc:
            sampling.assert_table_permitted(table, "prod")
        assert exc.value.error_code == "sampling_table_unverified"

    @override_settings(CRUCIBLE_MODE="prod")
    def test_prod_setting_refuses(self, table):
        assert sampling.table_permitted(table) is False

    @pytest.mark.parametrize("mode", ["production", "PROD", "", "staging"])
    def test_unknown_modes_refuse(self, table, mode):
        assert sampling.table_permitted(table, mode) is False

    def test_no_setting_can_lift_it(self, db, table):
        assert not any("unverified" in key or "bypass" in key for key in REGISTRY)
        Setting.objects.create(key="sampling.allow_unverified", value=True)  # a stray row changes nothing
        assert sampling.table_permitted(table, "prod") is False


class TestCommand:
    def test_check_sampling_table(self, db, capsys):
        call_command("check_sampling_table")
        out = capsys.readouterr().out
        assert "Verified   False" in out and "Structure  OK" in out and "may use this table" in out

    @override_settings(CRUCIBLE_MODE="prod")
    def test_check_reports_prod_refusal(self, db, capsys):
        call_command("check_sampling_table")
        assert "REFUSES this table" in capsys.readouterr().out

    def test_unknown_table(self, db):
        with pytest.raises(CommandError):
            call_command("check_sampling_table", table="nope")
