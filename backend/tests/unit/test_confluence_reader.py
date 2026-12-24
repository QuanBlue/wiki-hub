from __future__ import annotations

import zipfile

import pytest

from app.core.exceptions import BadRequestError
from app.modules.import_export.confluence import (
    iter_attachments,
    iter_page_bodies,
    read_comments_and_likes,
    scan_archive,
)

XML_USER_CONTACT_INFO = """<root>
<object class="ConfluenceUserImpl">
  <id>u1</id>
  <property name="name">alice</property>
  <property name="emailAddress">alice@example.com</property>
  <property name="displayName">Alice Anderson</property>
</object>
<object class="Space"><id>s1</id><property name="key">ENG</property><property name="name">Engineering</property></object>
</root>"""


def test_scan_confluence_carries_user_contact_info(tmp_path):
    path = tmp_path / "export.zip"
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("entities.xml", XML_USER_CONTACT_INFO)

    spaces = scan_archive(path)

    assert len(spaces.users) == 1
    assert spaces.users[0].username == "alice"
    assert spaces.users[0].email == "alice@example.com"
    assert spaces.users[0].display_name == "Alice Anderson"

XML = """<root>
<object class="ConfluenceUserImpl"><id>u1</id><property name="name">alice</property></object>
<object class="Space"><id>s1</id><property name="key">ENG</property><property name="name">Engineering</property></object>
<object class="Page"><id>p1</id><property name="title">ENG</property><property name="space"><id>s1</id></property><property name="contentStatus">current</property><property name="creator"><id>u1</id></property><property name="creationDate">2024-01-01T10:00:00Z</property></object>
<object class="Page"><id>p2</id><property name="title">Guide</property><property name="space"><id>s1</id></property><property name="parent"><id>p1</id></property><property name="contentStatus">current</property><property name="creatorName">bob</property><property name="lastModifierName">alice</property><property name="lastModificationDate">bad-date</property></object>
<object class="Page"><id>p3</id><property name="title">Direct author</property><property name="space"><id>s1</id></property><property name="contentStatus">current</property><property name="creator">carol</property><property name="lastModifier">dave</property></object>
<object class="Page"><id>old</id><property name="title">Old</property><property name="space"><id>s1</id></property><property name="contentStatus">draft</property></object>
<object class="BodyContent"><property name="content"><id>p2</id></property><property name="body"><![CDATA[<p>Guide</p>]]></property></object>
<object class="Attachment"><id>a1</id><property name="title">manual.pdf</property><property name="containerContent"><id>p2</id></property><property name="contentType">application/pdf</property></object>
</root>"""


def _archive(tmp_path):
    path = tmp_path / "export.zip"
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("entities.xml", XML)
        archive.writestr("attachments/a1/manual.pdf", b"pdf")
    return path


def test_scan_and_iterate_confluence_archive(tmp_path):
    path = _archive(tmp_path)
    spaces = scan_archive(path)
    assert len(spaces) == 1
    assert spaces[0].key == "ENG" and spaces[0].attachment_count == 1
    assert [page.title for page in spaces[0].pages] == ["ENG", "Guide", "Direct author"]
    assert spaces[0].pages[0].creator == "alice"
    assert spaces[0].pages[2].creator == "carol"
    assert spaces[0].pages[2].last_modifier == "dave"
    assert list(iter_page_bodies(path)) == [("p2", "<p>Guide</p>")]
    attachments = list(iter_attachments(path))
    assert attachments[0][0].filename == "manual.pdf"
    assert attachments[0][1] == "attachments/a1/manual.pdf"


SPACE_METADATA_XML = """<root>
<object class="ConfluenceUserImpl"><id>u1</id><property name="name">alice</property></object>
<object class="Space"><id>s1</id><property name="key">ENG</property><property name="name">Engineering</property><property name="creationDate">2020-03-04T09:00:00Z</property><property name="creator"><id>u1</id></property></object>
<object class="Space"><id>s2</id><property name="key">OPS</property><property name="name">Operations</property><property name="creationDate">2021-05-06T09:00:00Z</property><property name="creatorName">bob</property></object>
<object class="Space"><id>s3</id><property name="key">HR</property><property name="name">HR</property></object>
</root>"""


def test_scan_confluence_space_creator_and_creation_date(tmp_path):
    path = tmp_path / "export.zip"
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("entities.xml", SPACE_METADATA_XML)

    spaces = {space.key: space for space in scan_archive(path)}

    # A reference to a User object elsewhere in the export resolves to a
    # username, same as it does for a page's creator.
    assert spaces["ENG"].creator == "alice"
    assert spaces["ENG"].created_at is not None
    assert spaces["ENG"].created_at.year == 2020

    # The compact form (the username inline, no separate User object) also
    # resolves without going through the reference lookup.
    assert spaces["OPS"].creator == "bob"
    assert spaces["OPS"].created_at.year == 2021

    # A single-space content export commonly omits both altogether - the
    # importer must fall back to the importing user, not crash.
    assert spaces["HR"].creator is None
    assert spaces["HR"].created_at is None


def test_confluence_reader_reports_invalid_archives(tmp_path):
    bad = tmp_path / "bad.zip"
    bad.write_bytes(b"not zip")
    with pytest.raises(BadRequestError):
        scan_archive(bad)
    empty = tmp_path / "empty.zip"
    with zipfile.ZipFile(empty, "w"):
        pass
    with pytest.raises(BadRequestError):
        scan_archive(empty)
    with pytest.raises(BadRequestError):
        list(iter_page_bodies(empty))


XML_GROUPS_AND_RESTRICTIONS = """<root>
<object class="ConfluenceUserImpl"><id>u1</id><property name="name">alice</property></object>
<object class="ConfluenceUserImpl"><id>u2</id><property name="name">bob</property></object>
<object class="Group"><id>g1</id><property name="name">developers</property></object>
<object class="Membership"><property name="group"><id>g1</id></property><property name="user"><id>u1</id></property></object>
<object class="Membership"><property name="groupName">developers</property><property name="userName">bob</property></object>
<object class="Space"><id>s1</id><property name="key">DEV</property><property name="name">Development</property></object>
<object class="SpacePermission"><property name="space"><id>s1</id></property><property name="type">VIEWSPACE</property><property name="group">developers</property></object>
<object class="Page"><id>p1</id><property name="title">Secret Spec</property><property name="space"><id>s1</id></property><property name="contentStatus">current</property></object>
<object class="ContentPermissionSet"><id>cps1</id><property name="type">view</property><property name="owningContent"><id>p1</id></property></object>
<object class="ContentPermission"><property name="owningSet"><id>cps1</id></property><property name="userName">alice</property></object>
</root>"""


def test_scan_confluence_archive_with_groups_and_restrictions(tmp_path):
    path = tmp_path / "groups_export.zip"
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("entities.xml", XML_GROUPS_AND_RESTRICTIONS)
    spaces = scan_archive(path)
    assert len(spaces) == 1
    assert spaces[0].key == "DEV"
    assert len(spaces.groups) == 1
    assert spaces.groups[0].name == "developers"
    assert sorted(spaces.groups[0].members) == ["alice", "bob"]
    assert len(spaces[0].permissions) == 1
    assert spaces[0].permissions[0].group_name == "developers"
    assert len(spaces[0].restrictions) == 1
    assert spaces[0].restrictions[0].page_id == "p1"
    assert spaces[0].restrictions[0].user_name == "alice"
    assert spaces[0].restrictions[0].restriction_type == "view"


XML_CROWD_MEMBERSHIPS = """<root>
<object class="InternalDirectoryUser"><id>u10</id><property name="name">anhdt187</property></object>
<object class="InternalDirectoryUser"><id>u20</id><property name="name">anpb7</property></object>
<object class="InternalDirectoryGroup"><id>g10</id><property name="name">confluence-users</property></object>
<object class="InternalDirectoryMembership" package="com.atlassian.crowd.model.membership">
  <id>m1</id>
  <property name="membershipType">GROUP_USER</property>
  <property name="parentName">confluence-users</property>
  <property name="childName">anhdt187</property>
</object>
<object class="InternalDirectoryMembership">
  <id>m2</id>
  <property name="lowerParentName">confluence-users</property>
  <property name="lowerChildName">anpb7</property>
</object>
<object class="Space"><id>s10</id><property name="key">TEST</property><property name="name">Test Space</property></object>
</root>"""


def test_scan_confluence_crowd_internal_directory_memberships(tmp_path):
    path = tmp_path / "crowd_export.zip"
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("entities.xml", XML_CROWD_MEMBERSHIPS)
    spaces = scan_archive(path)
    assert len(spaces) == 1
    assert len(spaces.groups) == 1
    assert spaces.groups[0].name == "confluence-users"
    assert sorted(spaces.groups[0].members) == ["anhdt187", "anpb7"]


XML_USERKEY_MEMBERSHIPS = """<root>
<object class="ConfluenceUserImpl">
  <id>u100</id>
  <property name="key">2c91808465fb1234567890abcdef1234</property>
  <property name="name">anhdt187</property>
  <property name="lowerName">anhdt187</property>
</object>
<object class="InternalDirectoryGroup"><id>g100</id><property name="name">dms4_mem</property></object>
<object class="InternalDirectoryMembership">
  <property name="parentName">dms4_mem</property>
  <property name="childName">2c91808465fb1234567890abcdef1234</property>
</object>
<object class="Space"><id>s100</id><property name="key">DMS4</property><property name="name">DMS4 Space</property></object>
</root>"""


def test_scan_confluence_userkey_memberships(tmp_path):
    path = tmp_path / "userkey_export.zip"
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("entities.xml", XML_USERKEY_MEMBERSHIPS)
    spaces = scan_archive(path)
    assert len(spaces) == 1
    assert len(spaces.groups) == 1
    assert spaces.groups[0].name == "dms4_mem"
    assert spaces.groups[0].members == ["anhdt187"]


XML_HIBERNATE_MEMBERSHIPS = """<root>
<object class="InternalUser" package="com.atlassian.crowd.model.user">
  <id name="id">229377</id>
  <property name="name">thongnm1</property>
  <property name="lowerName">thongnm1</property>
</object>
<object class="InternalGroup" package="com.atlassian.crowd.model.group">
  <id name="id">163842</id>
  <property name="name">confluence-users</property>
  <property name="lowerName">confluence-users</property>
</object>
<object class="HibernateMembership" package="com.atlassian.crowd.embedded.hibernate2">
  <id name="id">294913</id>
  <property name="parentGroup" class="InternalGroup" package="com.atlassian.crowd.model.group"><id name="id">163842</id></property>
  <property name="userMember" class="InternalUser" package="com.atlassian.crowd.model.user"><id name="id">229377</id></property>
</object>
<object class="Space"><id>s200</id><property name="key">TEST2</property><property name="name">Test Space 2</property></object>
</root>"""


def test_scan_confluence_hibernate_memberships(tmp_path):
    path = tmp_path / "hibernate_export.zip"
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("entities.xml", XML_HIBERNATE_MEMBERSHIPS)
    spaces = scan_archive(path)
    assert len(spaces) == 1
    assert len(spaces.groups) == 1
    assert spaces.groups[0].name == "confluence-users"
    assert spaces.groups[0].members == ["thongnm1"]


def test_scan_names_the_mistake_when_given_a_wikihub_backup(tmp_path):
    """The two import cards both take a `.zip`, so feeding one the other's
    archive is routine. Saying "does not contain entities.xml" is true and
    tells the user nothing about what to do next."""
    path = tmp_path / "wikihub-full-backup.zip"
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("manifest.json", "{}")
        archive.writestr("data/workspace.json", "{}")

    with pytest.raises(BadRequestError) as excinfo:
        scan_archive(path)
    assert "WikiHub backup" in str(excinfo.value)
    assert "Restore WikiHub Backup" in str(excinfo.value)
    assert excinfo.value.code == "wrong_archive_format"


def test_scan_keeps_the_generic_message_for_a_merely_broken_archive(tmp_path):
    """Only an archive recognisable as the *other* format gets redirected; a
    zip that is simply wrong must not be mislabelled as a WikiHub backup."""
    path = tmp_path / "nonsense.zip"
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("readme.txt", "not an export")

    with pytest.raises(BadRequestError) as excinfo:
        scan_archive(path)
    assert "entities.xml" in str(excinfo.value)
    assert "WikiHub backup" not in str(excinfo.value)


XML_PAGE_TIMESTAMPS = """<root>
<object class="Space"><id>s1</id><property name="key">DSP</property><property name="name">Digital Sales</property><property name="creationDate">2022-01-15 08:30:00.000</property></object>
<object class="Page">
  <id>p1</id>
  <property name="title">DSP.DienQuang</property>
  <property name="space"><id>s1</id></property>
  <property name="contentStatus">current</property>
  <property name="creatorName">admin</property>
  <property name="lastModifierName">chientm4</property>
  <property name="creationDate"><id>106727221</id><date>2022-09-26 14:04:47.000</date></property>
  <property name="lastModificationDate"><id>106727222</id><date>2023-05-11 10:25:31.000</date></property>
</object>
<object class="Page">
  <id>p2</id>
  <property name="title">ISO Date Page</property>
  <property name="space"><id>s1</id></property>
  <property name="contentStatus">current</property>
  <property name="creationDate">2024-06-01T12:00:00Z</property>
  <property name="lastModificationDate">2024-06-02T15:30:00+00:00</property>
</object>
</root>"""


def test_scan_confluence_page_creation_and_last_modified_date(tmp_path):
    path = tmp_path / "timestamps_export.zip"
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("entities.xml", XML_PAGE_TIMESTAMPS)

    spaces = scan_archive(path)
    assert len(spaces) == 1
    dsp_space = spaces[0]
    assert dsp_space.key == "DSP"
    assert dsp_space.created_at is not None
    assert dsp_space.created_at.year == 2022
    assert dsp_space.created_at.month == 1
    assert dsp_space.created_at.day == 15

    pages_by_title = {p.title: p for p in dsp_space.pages}
    p1 = pages_by_title["DSP.DienQuang"]
    assert p1.created_at is not None
    assert p1.created_at.year == 2022
    assert p1.created_at.month == 9
    assert p1.created_at.day == 26
    assert p1.created_at.hour == 14
    assert p1.created_at.minute == 4
    assert p1.created_at.second == 47

    assert p1.updated_at is not None
    assert p1.updated_at.year == 2023
    assert p1.updated_at.month == 5
    assert p1.updated_at.day == 11
    assert p1.updated_at.hour == 10
    assert p1.updated_at.minute == 25
    assert p1.updated_at.second == 31

    p2 = pages_by_title["ISO Date Page"]
    assert p2.created_at is not None
    assert p2.created_at.year == 2024
    assert p2.created_at.month == 6
    assert p2.created_at.day == 1

    assert p2.updated_at is not None
    assert p2.updated_at.year == 2024
    assert p2.updated_at.month == 6
    assert p2.updated_at.day == 2


XML_UNTIDY = """<root>
<object class="Space"><id>s1</id><property name="key">ENG</property><property name="name">Engineering</property></object>
<object class="Space"><id>s2</id><property name="creatorName">nobody</property></object>
<object class="InternalUser"><id>u1</id><property name="name">alice</property><property name="email">alice@example.com</property></object>
<object class="InternalUser"><id>u2</id><property name="email">ghost@example.com</property></object>
<object class="InternalGroup"><id>g1</id><property name="name">Developers</property></object>
<object class="InternalGroup"><id>g2</id></object>
<object class="HibernateMembership"><property name="parentName">Developers</property></object>
<object class="HibernateMembership"><property name="parentGroup"><id>g-gone</id></property><property name="userMember"><id>u-gone</id></property></object>
<object class="HibernateMembership"><property name="parentName">Auditors</property><property name="childName">alice</property></object>
<object class="Page"><id>p1</id><property name="title">Guide</property><property name="space"><id>s1</id></property><property name="contentStatus">current</property></object>
<object class="Page"><id>p2</id><property name="title">Elsewhere</property><property name="space"><id>s-gone</id></property><property name="contentStatus">current</property></object>
<object class="Attachment"><id>a1</id><property name="title">a.pdf</property><property name="containerContent"><id>p1</id></property></object>
<object class="Attachment"><id>a2</id><property name="title">b.pdf</property><property name="containerContent"><id>p2</id></property></object>
<object class="SpacePermission"><property name="space"><id>s1</id></property><property name="type">VIEWSPACE</property><property name="userName">alice</property></object>
<object class="SpacePermission"><property name="space"><id>s1</id></property></object>
<object class="SpacePermission"><property name="space"><id>s-gone</id></property><property name="type">VIEWSPACE</property><property name="userName">alice</property></object>
<object class="ContentPermissionSet"><id>c1</id><property name="type">View</property><property name="owningContent"><id>p1</id></property></object>
<object class="ContentPermissionSet"><id>c2</id><property name="type">View</property></object>
<object class="ContentPermissionSet"><id>c3</id><property name="type">View</property><property name="owningContent"><id>p2</id></property></object>
<object class="ContentPermission"><property name="owningSet"><id>c1</id></property><property name="userName">alice</property></object>
<object class="ContentPermission"><property name="userName">alice</property></object>
<object class="ContentPermission"><property name="owningSet"><id>c2</id></property><property name="userName">alice</property></object>
<object class="ContentPermission"><property name="owningSet"><id>c3</id></property><property name="userName">alice</property></object>
<object class="Like"><property name="content"><id>p1</id></property><property name="username">alice</property></object>
<object class="Like"><property name="content"><id>p1</id></property></object>
</root>"""


def test_records_that_name_nothing_or_something_not_exported_are_left_out(tmp_path):
    path = tmp_path / "untidy.zip"
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("entities.xml", XML_UNTIDY)

    spaces = scan_archive(path)
    _, likes = read_comments_and_likes(path)

    assert [space.key for space in spaces] == ["ENG"]
    engineering = spaces[0]
    assert [page.title for page in engineering.pages] == ["Guide"]
    assert engineering.attachment_count == 1
    assert [(p.perm_type, p.user_name) for p in engineering.permissions] == [("VIEWSPACE", "alice")]
    assert [(r.page_id, r.restriction_type) for r in engineering.restrictions] == [("p1", "view")]
    assert [user.username for user in spaces.users] == ["alice"]
    # A group known only from a membership is kept; a membership of nobody, or of nothing, is not.
    assert {group.name: group.members for group in spaces.groups} == {
        "Developers": [],
        "Auditors": ["alice"],
    }
    assert [(like.content_id, like.user) for like in likes] == [("p1", "alice")]
