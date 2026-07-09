session.input.attachment.readAsBuffer (0,function (error, data) {
    if (error) {
     session.output.write(error);
    }
    else {
    session.output.write(data.slice(500, 2000))
}
});
